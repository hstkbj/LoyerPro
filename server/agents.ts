import type express from 'express';
import { randomInt } from 'node:crypto';
import { requireSuperAdmin, getAdmin } from './integrations.js';

// ------------------------------------------------------------------
// Agents immobiliers : inscription publique (téléphone + mot de passe, e-mail facultatif)
// et réinitialisation du mot de passe par le superadmin.
// ------------------------------------------------------------------

type Rate = (name: string, max: number, windowMs: number) => express.RequestHandler;

function canonicalPhone(raw: string): string {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('229')) d = d.slice(3);
  if (d.length === 10 && d.startsWith('01')) d = d.slice(2);
  return d;
}

function tempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let p = '';
  for (let i = 0; i < 12; i++) p += chars[randomInt(chars.length)];
  return p + '7!';
}

const clean = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);

export function registerAgentRoutes(app: express.Express, rateLimit: Rate) {
  // Propriétaire Piloth inscrit SANS e-mail : compte créé côté serveur (téléphone + mot de passe).
  app.post('/api/owners/register', rateLimit('owner-register', 10, 3600_000), async (req, res) => {
    try {
      if (clean(req.body?.website, 50)) return res.json({ ok: true });
      const full_name = clean(req.body?.full_name, 120);
      const phoneLocal = canonicalPhone(clean(req.body?.phone_local, 30));
      const phoneFull = clean(req.body?.phone, 30);
      const country = clean(req.body?.country, 60);
      const city = clean(req.body?.city, 80);
      const password = String(req.body?.password || '');
      const referred_by = clean(req.body?.referred_by, 20);
      if (full_name.length < 2) return res.status(400).json({ error: 'Nom et prénom requis.' });
      if (!/^\d{6,12}$/.test(phoneLocal)) return res.status(400).json({ error: 'Numéro de téléphone invalide.' });
      if (password.length < 8) return res.status(400).json({ error: 'Mot de passe : 8 caractères minimum.' });
      const admin = getAdmin();
      const login_email = `owner-${phoneLocal}@owners.daheemo.com`;
      const { data, error } = await admin.auth.admin.createUser({
        email: login_email, password, email_confirm: true,
        user_metadata: { full_name, phone: phoneFull, role: 'owner', country, city, referred_by: referred_by || undefined },
      });
      if (error || !data?.user) {
        const dup = /already|registered|exists/i.test(error?.message || '');
        return res.status(dup ? 409 : 400).json({ error: dup ? 'Un compte existe déjà avec ce numéro. Connectez-vous.' : (error?.message || 'Création impossible.') });
      }
      await admin.from('profiles').update({ country, city, phone: phoneFull }).eq('id', data.user.id);
      res.json({ ok: true, login_email });
    } catch (e) {
      res.status(500).json({ error: (e as Error).message || 'Erreur serveur.' });
    }
  });

  app.post('/api/agents/register', rateLimit('agent-register', 10, 3600_000), async (req, res) => {
    try {
      if (clean(req.body?.website, 50)) return res.json({ ok: true }); // pot de miel
      const last_name = clean(req.body?.last_name, 60);
      const first_name = clean(req.body?.first_name, 60);
      const agency_name = clean(req.body?.agency_name, 120);
      const phone = canonicalPhone(clean(req.body?.phone, 30));
      const email = clean(req.body?.email, 160).toLowerCase();
      const city = clean(req.body?.city, 80);
      const neighborhood = clean(req.body?.neighborhood, 80);
      const intervention_zone = clean(req.body?.intervention_zone, 200);
      const password = String(req.body?.password || '');
      const types: string[] = Array.isArray(req.body?.property_types)
        ? req.body.property_types.map((t: unknown) => clean(t, 40)).filter(Boolean).slice(0, 15) : [];
      const avatar = typeof req.body?.avatar_url === 'string' ? req.body.avatar_url : '';

      if (last_name.length < 2 || first_name.length < 2) return res.status(400).json({ error: 'Nom et prénom requis.' });
      if (!/^\d{8}$/.test(phone)) return res.status(400).json({ error: 'Numéro WhatsApp invalide (8 chiffres, ex. 97 00 00 00).' });
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
      if (!city) return res.status(400).json({ error: 'Ville requise.' });
      if (password.length < 8) return res.status(400).json({ error: 'Mot de passe : 8 caractères minimum.' });
      if (avatar && (!/^data:image\/(png|jpe?g|webp);base64,/.test(avatar) || avatar.length > 70_000)) {
        return res.status(400).json({ error: 'Photo de profil invalide ou trop lourde.' });
      }

      const admin = getAdmin();
      const login_email = `agent-${phone}@agents.daheemo.com`;
      const full_name = `${first_name} ${last_name}`;
      const { data, error } = await admin.auth.admin.createUser({
        email: login_email, password, email_confirm: true,
        user_metadata: { full_name, phone: `+229${phone}` },
      });
      if (error || !data?.user) {
        const dup = /already|registered|exists/i.test(error?.message || '');
        return res.status(dup ? 409 : 400).json({ error: dup ? 'Un compte existe déjà avec ce numéro.' : (error?.message || 'Création impossible.') });
      }
      const id = data.user.id;
      const { error: pe } = await admin.from('profiles').upsert({
        id, email: email || login_email, full_name, phone: `+229${phone}`, role: 'agent',
        agency_name: agency_name || null, city, neighborhood: neighborhood || null,
        intervention_zone: intervention_zone || null, agent_property_types: types,
        avatar_url: avatar || null, verification_status: 'unverified', is_suspended: false,
      }, { onConflict: 'id' });
      if (pe) {
        await admin.auth.admin.deleteUser(id);
        return res.status(500).json({ error: `Profil non créé : ${pe.message}` });
      }
      await admin.from('subscriptions').delete().eq('user_id', id);
      res.json({ ok: true, login_email });
    } catch (e) {
      res.status(500).json({ error: (e as Error).message || 'Erreur serveur.' });
    }
  });

  app.post('/api/admin/agents/:id/reset-password', rateLimit('reset-agent', 20, 3600_000), async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const id = String(req.params.id);
    const { data: p } = await ctx.admin.from('profiles').select('id, role').eq('id', id).maybeSingle();
    if (!p || p.role !== 'agent') return res.status(404).json({ error: 'Agent introuvable.' });
    const password = tempPassword();
    const { error } = await ctx.admin.auth.admin.updateUserById(id, { password });
    if (error) return res.status(400).json({ error: error.message });
    res.json({ ok: true, temp_password: password });
  });
}
