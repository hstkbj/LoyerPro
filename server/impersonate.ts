import type express from 'express';
import { requireSuperAdmin } from './integrations.js';

type Rate = (name: string, max: number, windowMs: number) => express.RequestHandler;

/** « Entrer dans un compte » (super admin) : le serveur vérifie le rôle, enregistre l'accès, et fournit un jeton à usage unique. */
export function registerImpersonationRoutes(app: express.Express, rateLimit: Rate) {
  app.post('/api/admin/impersonate/start', rateLimit('impersonate', 30, 3600_000), async (req, res) => {
    try {
      const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
      const targetId = String(req.body?.user_id || '');
      if (!/^[0-9a-f-]{36}$/i.test(targetId)) return res.status(400).json({ error: 'Compte invalide.' });
      if (targetId === ctx.user.id) return res.status(400).json({ error: 'Vous êtes déjà dans votre compte.' });
      const { data: p } = await ctx.admin.from('profiles').select('id, full_name, role, is_suspended').eq('id', targetId).maybeSingle();
      if (!p) return res.status(404).json({ error: 'Compte introuvable.' });
      if (p.role === 'superadmin') return res.status(403).json({ error: 'Impossible d’entrer dans un compte super admin.' });
      if (p.is_suspended) return res.status(409).json({ error: 'Ce compte est suspendu : réactivez-le d’abord.' });
      const { data: au, error: ae } = await ctx.admin.auth.admin.getUserById(targetId);
      const email = au?.user?.email;
      if (ae || !email) return res.status(409).json({ error: 'Ce compte n’a pas d’adresse e-mail : entrée impossible.' });
      const { data: link, error: le } = await ctx.admin.auth.admin.generateLink({ type: 'magiclink', email });
      const tokenHash = link?.properties?.hashed_token;
      if (le || !tokenHash) return res.status(500).json({ error: 'Création de l’accès impossible.' });
      const { data: row } = await ctx.admin.from('admin_impersonations').insert({ admin_id: ctx.user.id, target_id: targetId, target_name: p.full_name, target_role: p.role }).select('id').single();
      return res.json({ token_hash: tokenHash, id: row?.id || null, target: { id: p.id, name: p.full_name, role: p.role, email } });
    } catch (e: any) {
      console.error('[impersonate/start]', e?.message);
      return res.status(500).json({ error: 'Erreur serveur.' });
    }
  });

  app.post('/api/admin/impersonate/end', rateLimit('impersonate-end', 60, 3600_000), async (req, res) => {
    try {
      const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
      const id = String(req.body?.id || '');
      if (/^[0-9a-f-]{36}$/i.test(id)) await ctx.admin.from('admin_impersonations').update({ ended_at: new Date().toISOString() }).eq('id', id).eq('admin_id', ctx.user.id).is('ended_at', null);
      return res.json({ ok: true });
    } catch { return res.json({ ok: true }); }
  });
}
