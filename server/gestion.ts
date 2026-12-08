import type express from 'express';
import { randomInt } from 'node:crypto';
import {
  requireSuperAdmin, escapeHtml,
  getMailTransport, getMailFromHeader, getTwilioConfig, sendTwilio,
} from './integrations.js';

// ------------------------------------------------------------------
// Équipe « Daheemo Gestion » : création et gestion des comptes gestionnaires par le superadmin.
// ------------------------------------------------------------------

type Rate = (name: string, max: number, windowMs: number) => express.RequestHandler;

const baseUrl = () => (process.env.APP_URL || process.env.VITE_SITE_URL || 'https://daheemo.com').trim().replace(/\/+$/, '');

function tempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let p = '';
  for (let i = 0; i < 12; i++) p += chars[randomInt(chars.length)];
  return p + '7!';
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

}
