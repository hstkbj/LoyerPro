import type express from 'express';
import { randomInt } from 'node:crypto';
import {
  getAdmin, requireSuperAdmin, escapeHtml, logMessage,
  getMailTransport, getMailFromHeader, getTwilioConfig, sendTwilio, pushToUser,
} from './integrations.js';

// ------------------------------------------------------------------
// Équipe « Daheemo Gestion » : création des comptes gestionnaires par le superadmin,
// attribution d'un bien à un gestionnaire et notifications (in-app + push + e-mail + SMS).
// ------------------------------------------------------------------

type Rate = (name: string, max: number, windowMs: number) => express.RequestHandler;

const baseUrl = () => (process.env.APP_URL || process.env.VITE_SITE_URL || 'https://daheemo.com').trim().replace(/\/+$/, '');

function tempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let p = '';
  for (let i = 0; i < 12; i++) p += chars[randomInt(chars.length)];
  return p + '7!';
}

export interface NotifyOptions {
  userId: string;
  title: string;
  body: string;
  url: string;
  /** Envoyer aussi un e-mail / un SMS (selon la configuration Intégrations). */
  email?: boolean;
  sms?: boolean;
}

/** Notifie un utilisateur sur tous les canaux disponibles. Ne lève jamais : renvoie ce qui est parti. */
export async function notifyUser(o: NotifyOptions): Promise<{ inApp: boolean; push: number; email: boolean; sms: boolean }> {
  const out = { inApp: false, push: 0, email: false, sms: false };
  const admin = getAdmin();
  if (!admin) return out;

  try {
    const { error } = await admin.from('notifications').insert({ user_id: o.userId, title: o.title, body: o.body, url: o.url });
    out.inApp = !error;
  } catch { /* table absente : on continue */ }

  try { out.push = (await pushToUser(o.userId, o.title, o.body, o.url)).sent; } catch { /* pas d'abonnement */ }

  const { data: p } = await admin.from('profiles').select('email, phone, full_name').eq('id', o.userId).maybeSingle();

  if (o.email && p?.email) {
    try {
      const transport = await getMailTransport();
      if (transport) {
        const link = `${baseUrl()}${o.url}`;
        await transport.sendMail({
          from: await getMailFromHeader(),
          to: p.email,
          subject: o.title,
          html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1F2937">
            <h2 style="color:#EA5D6E;margin:0 0 12px">${escapeHtml(o.title)}</h2>
            <p>Bonjour ${escapeHtml(p.full_name || '')},</p>
            <p>${escapeHtml(o.body)}</p>
            <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#EA5D6E;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Ouvrir Daheemo</a></p>
          </div>`,
        });
        out.email = true;
      }
    } catch { /* SMTP indisponible */ }
  }

  if (o.sms && p?.phone) {
    try {
      const t = await getTwilioConfig();
      if (t.smsReady) {
        const text = `Daheemo : ${o.title}. ${o.body}`.slice(0, 300);
        const r = await sendTwilio('sms', p.phone, text);
        await logMessage({ channel: 'sms', recipient: p.phone, preview: text, status: 'sent', provider_id: r.sid });
        out.sms = true;
      }
    } catch (e: any) {
      await logMessage({ channel: 'sms', recipient: p.phone, preview: o.title, status: 'failed', error: e?.message });
    }
  }
  return out;
}

export function registerGestionRoutes(app: express.Express, rateLimit: Rate) {
  // Création d'un gestionnaire (superadmin) : compte + mot de passe temporaire envoyé par e-mail / SMS.
  app.post('/api/admin/gestionnaires', rateLimit('create-manager', 20, 3600_000), async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const full_name = String(req.body?.full_name || '').trim().slice(0, 120);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const phone = String(req.body?.phone || '').trim().slice(0, 30);
    if (full_name.length < 2) return res.status(400).json({ error: 'Nom complet requis.' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });

    const password = tempPassword();
    const { data, error } = await ctx.admin.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name, phone },
    });
    if (error || !data?.user) {
      return res.status(400).json({ error: /already|registered|exists/i.test(error?.message || '') ? 'Un compte existe déjà avec cet e-mail.' : (error?.message || 'Création impossible.') });
    }
    const id = data.user.id;
    // Le déclencheur d'inscription crée un profil « propriétaire » : on le passe en gestionnaire.
    const { error: pe } = await ctx.admin.from('profiles').upsert({
      id, email, full_name, phone, role: 'gestionnaire', verification_status: 'verified', is_suspended: false,
    }, { onConflict: 'id' });
    if (pe) {
      await ctx.admin.auth.admin.deleteUser(id);
      return res.status(500).json({ error: `Profil non créé : ${pe.message}` });
    }
    await ctx.admin.from('subscriptions').delete().eq('user_id', id);

    let emailed = false;
    let texted = false;
    try {
      const transport = await getMailTransport();
      if (transport) {
        await transport.sendMail({
          from: await getMailFromHeader(),
          to: email,
          subject: 'Votre accès gestionnaire Daheemo',
          html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1F2937">
            <h2 style="color:#EA5D6E;margin:0 0 12px">Bienvenue dans l'équipe Daheemo Gestion</h2>
            <p>Bonjour ${escapeHtml(full_name)},</p>
            <p>Votre compte gestionnaire est prêt.</p>
            <p><strong>E-mail :</strong> ${escapeHtml(email)}<br><strong>Mot de passe temporaire :</strong> ${escapeHtml(password)}</p>
            <p>Connectez-vous puis changez ce mot de passe dès que possible.</p>
            <p><a href="${escapeHtml(baseUrl())}/login" style="display:inline-block;background:#EA5D6E;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Se connecter</a></p>
          </div>`,
        });
        emailed = true;
      }
    } catch { /* le mot de passe est aussi renvoyé au superadmin */ }
    if (phone) {
      try {
        const t = await getTwilioConfig();
        if (t.smsReady) { await sendTwilio('sms', phone, `Daheemo Gestion : votre compte est créé. Connexion ${baseUrl()}/login - e-mail ${email}, mot de passe temporaire ${password}`); texted = true; }
      } catch { /* ignoré */ }
    }
    res.json({ ok: true, id, temp_password: password, emailed, texted });
  });

  // Nouveau mot de passe temporaire pour un gestionnaire.
  app.post('/api/admin/gestionnaires/:id/reset-password', rateLimit('reset-manager', 20, 3600_000), async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const id = String(req.params.id);
    const { data: p } = await ctx.admin.from('profiles').select('id, role, email, full_name').eq('id', id).maybeSingle();
    if (!p || p.role !== 'gestionnaire') return res.status(404).json({ error: 'Gestionnaire introuvable.' });
    const password = tempPassword();
    const { error } = await ctx.admin.auth.admin.updateUserById(id, { password });
    if (error) return res.status(400).json({ error: error.message });
    let emailed = false;
    try {
      const transport = await getMailTransport();
      if (transport && p.email) {
        await transport.sendMail({
          from: await getMailFromHeader(), to: p.email, subject: 'Nouveau mot de passe Daheemo',
          html: `<p>Bonjour ${escapeHtml(p.full_name || '')},</p><p>Votre mot de passe temporaire : <strong>${escapeHtml(password)}</strong></p><p>Changez-le dès votre connexion.</p>`,
        });
        emailed = true;
      }
    } catch { /* ignoré */ }
    res.json({ ok: true, temp_password: password, emailed });
  });

  // Attribution d'un bien à un gestionnaire (ou retrait) + notifications.
  app.post('/api/admin/gestion/assign', rateLimit('assign-manager', 120, 3600_000), async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const propertyId = String(req.body?.property_id || '');
    const managerId = req.body?.manager_id ? String(req.body.manager_id) : null;
    if (!propertyId) return res.status(400).json({ error: 'Bien requis.' });

    const { data: prop } = await ctx.admin.from('properties').select('id, title, city, user_id, manager_id').eq('id', propertyId).maybeSingle();
    if (!prop) return res.status(404).json({ error: 'Bien introuvable.' });

    if (managerId) {
      const { data: m } = await ctx.admin.from('profiles').select('id, role, is_suspended, full_name').eq('id', managerId).maybeSingle();
      if (!m || m.role !== 'gestionnaire' || m.is_suspended) return res.status(400).json({ error: 'Ce gestionnaire est introuvable ou suspendu.' });
    }

    const patch = managerId
      ? { manager_id: managerId, management_mode: 'managed', manager_assigned_at: new Date().toISOString() }
      : { manager_id: null, manager_assigned_at: null };
    const { error } = await ctx.admin.from('properties').update(patch).eq('id', propertyId);
    if (error) return res.status(500).json({ error: error.message });

    const sent: Record<string, unknown> = {};
    if (managerId && managerId !== prop.manager_id) {
      sent.manager = await notifyUser({
        userId: managerId,
        title: 'Un bien vous a été confié',
        body: `« ${prop.title} » (${prop.city}) est désormais sous votre gestion.`,
        url: `/gestion/${prop.id}`,
        email: true,
        sms: true,
      });
      sent.owner = await notifyUser({
        userId: prop.user_id,
        title: 'Votre bien est géré par Daheemo',
        body: `Un gestionnaire Daheemo s'occupe maintenant de « ${prop.title} ».`,
        url: '/dashboard/properties',
      });
    }
    if (prop.manager_id && prop.manager_id !== managerId) {
      sent.previous = await notifyUser({
        userId: prop.manager_id,
        title: 'Un bien ne vous est plus confié',
        body: `« ${prop.title} » a été retiré de votre portefeuille.`,
        url: '/gestion',
      });
    }
    res.json({ ok: true, notified: sent });
  });
}
