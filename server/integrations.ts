import type express from 'express';
import nodemailer from 'nodemailer';
import * as webpushModule from 'web-push';
import { createClient } from '@supabase/supabase-js';

// ------------------------------------------------------------------
// Intégrations pilotées depuis la console superadmin : SMTP, Twilio (SMS + WhatsApp)
// et notifications Web Push. Les réglages sont stockés dans la table
// `integration_settings` (jamais lisible par le navigateur) ; à défaut, les
// variables d'environnement sont utilisées. Les secrets ne sont jamais renvoyés.
// ------------------------------------------------------------------

// web-push est un module CommonJS : on accepte les deux formes d'import (ESM natif ou bundle).
const webpush: typeof webpushModule = (webpushModule as any).default ?? webpushModule;

type Key = 'smtp' | 'twilio' | 'push';
type Settings = Record<string, any>;

export function getAdmin() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

export const escapeHtml = (s: string) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// ---- Lecture des réglages (cache court) --------------------------------------------------------

let cache: { at: number; data: Record<Key, Settings> } | null = null;

async function loadDb(): Promise<Record<Key, Settings>> {
  if (cache && Date.now() - cache.at < 15_000) return cache.data;
  const data: Record<Key, Settings> = { smtp: {}, twilio: {}, push: {} };
  const admin = getAdmin();
  if (admin) {
    const { data: rows } = await admin.from('integration_settings').select('key, value');
    for (const r of rows || []) if (r.key in data) data[r.key as Key] = (r.value as Settings) || {};
  }
  cache = { at: Date.now(), data };
  return data;
}

const clean = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const PLACEHOLDER = /votre-|example\.com|xxxx|changeme/i;

export async function getSmtpConfig() {
  const db = (await loadDb()).smtp;
  const host = clean(db.host) || clean(process.env.SMTP_HOST);
  const user = clean(db.user) || clean(process.env.SMTP_USER);
  const pass = clean(db.pass) || clean(process.env.SMTP_PASS);
  const port = Number(db.port || process.env.SMTP_PORT || 587);
  const fromEmail = clean(db.from_email) || clean(process.env.EMAIL_FROM) || 'no-reply@daheemo.com';
  const fromName = clean(db.from_name) || clean(process.env.EMAIL_FROM_NAME) || 'Daheemo';
  const ok = Boolean(host && user && pass) && ![host, user, pass].some((v) => PLACEHOLDER.test(v));
  return { host, user, pass, port, fromEmail, fromName, ok, source: clean(db.host) ? 'database' : ok ? 'env' : 'none' };
}

export async function getMailTransport() {
  const c = await getSmtpConfig();
  if (!c.ok) return null;
  const transport = nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.port === 465,
    auth: { user: c.user, pass: c.pass },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 8000,
  });
  // Les comptes créés sans e-mail ont une adresse technique : on n'y envoie rien.
  const send = transport.sendMail.bind(transport);
  (transport as any).sendMail = (opts: any, ...rest: any[]) => {
    const to = Array.isArray(opts?.to) ? opts.to.join(',') : String(opts?.to || '');
    if (/@(agents|owners|tenants)\.daheemo\.com/i.test(to)) return Promise.resolve({ accepted: [], rejected: [], skipped: true });
    return (send as any)(opts, ...rest);
  };
  return transport;
}

export async function getMailFrom() {
  const c = await getSmtpConfig();
  return { email: c.fromEmail, name: c.fromName };
}

export async function getMailFromHeader() {
  const c = await getSmtpConfig();
  return `"${c.fromName.replace(/"/g, '')}" <${c.fromEmail}>`;
}

export async function getTwilioConfig() {
  const db = (await loadDb()).twilio;
  const sid = clean(db.account_sid) || clean(process.env.TWILIO_ACCOUNT_SID);
  const token = clean(db.auth_token) || clean(process.env.TWILIO_AUTH_TOKEN);
  const smsFrom = clean(db.sms_from) || clean(process.env.TWILIO_SMS_FROM);
  const messagingService = clean(db.messaging_service_sid) || clean(process.env.TWILIO_MESSAGING_SERVICE_SID);
  const waFrom = clean(db.whatsapp_from) || clean(process.env.TWILIO_WHATSAPP_FROM);
  const cc = (clean(db.default_country_code) || clean(process.env.TWILIO_DEFAULT_COUNTRY_CODE) || '229').replace(/\D/g, '');
  const ok = /^AC[0-9a-f]{32}$/i.test(sid) && Boolean(token);
  return {
    sid, token, smsFrom, messagingService, waFrom, cc, ok,
    smsReady: ok && Boolean(smsFrom || messagingService),
    waReady: ok && Boolean(waFrom),
    source: clean(db.account_sid) ? 'database' : ok ? 'env' : 'none',
  };
}

// ---- Twilio ----------------------------------------------------------------------------------

/** Met un numéro au format international E.164 (ex. 0197000000 → +2290197000000). */
export function toE164(raw: string, countryCode: string): string | null {
  let s = String(raw || '').replace(/[\s().-]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!s.startsWith('+')) s = '+' + countryCode + s.replace(/\D/g, '');
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

export async function sendTwilio(channel: 'sms' | 'whatsapp', to: string, body: string): Promise<{ sid: string; status: string }> {
  const c = await getTwilioConfig();
  if (!c.ok) throw new Error('Twilio non configuré (Account SID / Auth Token).');
  if (channel === 'sms' && !c.smsReady) throw new Error('Numéro expéditeur SMS (ou Messaging Service) non configuré.');
  if (channel === 'whatsapp' && !c.waReady) throw new Error('Numéro expéditeur WhatsApp non configuré.');
  const num = toE164(to, c.cc);
  if (!num) throw new Error(`Numéro invalide : ${to}`);

  const form = new URLSearchParams();
  form.set('Body', body);
  if (channel === 'whatsapp') {
    form.set('To', `whatsapp:${num}`);
    form.set('From', c.waFrom.startsWith('whatsapp:') ? c.waFrom : `whatsapp:${c.waFrom}`);
  } else {
    form.set('To', num);
    if (c.messagingService) form.set('MessagingServiceSid', c.messagingService);
    else form.set('From', c.smsFrom);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${c.sid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(`${c.sid}:${c.token}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form,
      signal: ctrl.signal,
    });
    const j: any = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.message ? `Twilio ${j.code ?? r.status} : ${j.message}` : `Twilio HTTP ${r.status}`);
    return { sid: j.sid, status: j.status };
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('Twilio : délai dépassé.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// ---- Web Push --------------------------------------------------------------------------------

export async function getPushConfig() {
  const db = (await loadDb()).push;
  const pub = clean(db.vapid_public) || clean(process.env.VAPID_PUBLIC_KEY);
  const priv = clean(db.vapid_private) || clean(process.env.VAPID_PRIVATE_KEY);
  const subject = clean(db.subject) || clean(process.env.VAPID_SUBJECT) || 'mailto:contact@daheemo.com';
  return { pub, priv, subject, ok: Boolean(pub && priv), source: clean(db.vapid_public) ? 'database' : pub && priv ? 'env' : 'none' };
}

async function sendPushTo(subs: { id: string; endpoint: string; p256dh: string; auth: string }[], payload: object) {
  const c = await getPushConfig();
  if (!c.ok) throw new Error('Clés VAPID non configurées.');
  webpush.setVapidDetails(c.subject, c.pub, c.priv);
  const admin = getAdmin();
  let sent = 0, failed = 0;
  const dead: string[] = [];
  const body = JSON.stringify(payload);
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 86400 });
      sent++;
    } catch (e: any) {
      failed++;
      if (e?.statusCode === 404 || e?.statusCode === 410) dead.push(s.id);
    }
  }
  if (dead.length && admin) await admin.from('push_subscriptions').delete().in('id', dead);
  return { sent, failed };
}

/** Envoie une notification push à tous les appareils d'un utilisateur (utilisable depuis le serveur). */
export async function pushToUser(userId: string, title: string, body: string, url = '/dashboard') {
  const admin = getAdmin();
  if (!admin) return { sent: 0, failed: 0 };
  const { data } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', userId);
  if (!data?.length) return { sent: 0, failed: 0 };
  try { return await sendPushTo(data, { title, body, url }); } catch { return { sent: 0, failed: data.length }; }
}

// ---- Journaux --------------------------------------------------------------------------------

export async function logMessage(row: { channel: string; recipient: string; preview: string; status: 'sent' | 'failed'; error?: string; provider_id?: string; sender_id?: string; campaign_id?: string }) {
  const admin = getAdmin();
  if (!admin) return;
  try {
    await admin.from('message_logs').insert({ ...row, preview: row.preview.slice(0, 140), error: row.error?.slice(0, 300) || null });
  } catch (e) {
    console.error('message_logs insert failed:', e);
  }
}

// ---- Routes ----------------------------------------------------------------------------------

const DATA_TABLES = [
  'profiles', 'properties', 'tenants', 'contracts', 'payments', 'expenses', 'visits', 'inquiries',
  'property_applications', 'management_requests', 'property_management_requests', 'referrals',
  'payment_reminders', 'transactions', 'subscriptions', 'email_logs', 'message_logs', 'communication_campaigns',
] as const;
// Colonnes jamais exportées.
const HIDDEN_COLUMNS = new Set(['id_card_number']);

async function bearerUser(req: express.Request) {
  const admin = getAdmin();
  const header = String(req.headers.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!admin || !token) return null;
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return null;
  return { admin, user: data.user };
}

export async function requireSuperAdmin(req: express.Request, res: express.Response) {
  const ctx = await bearerUser(req);
  if (!ctx) { res.status(401).json({ error: 'Connexion requise.' }); return null; }
  const { data: p } = await ctx.admin.from('profiles').select('role, is_suspended').eq('id', ctx.user.id).maybeSingle();
  if (!p || p.role !== 'superadmin' || p.is_suspended) { res.status(403).json({ error: 'Accès réservé au superadmin.' }); return null; }
  return ctx;
}

const mask = (v: string) => (v ? '••••' + v.slice(-4) : '');

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  // Neutralise l'injection de formules dans Excel/Sheets.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function registerIntegrationRoutes(app: express.Express, rateLimit: (name: string, max: number, windowMs: number) => express.RequestHandler) {
  // --- État des intégrations (sans secrets) ---
  app.get('/api/admin/integrations', async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    cache = null;
    const [s, t, p] = await Promise.all([getSmtpConfig(), getTwilioConfig(), getPushConfig()]);
    const { count: subs } = await ctx.admin.from('push_subscriptions').select('id', { count: 'exact', head: true });
    res.json({
      smtp: { configured: s.ok, source: s.source, host: s.host, port: s.port, user: s.user, pass_set: Boolean(s.pass), from_email: s.fromEmail, from_name: s.fromName },
      twilio: { configured: t.ok, source: t.source, account_sid: t.sid, auth_token_set: Boolean(t.token), sms_from: t.smsFrom, messaging_service_sid: t.messagingService, whatsapp_from: t.waFrom, default_country_code: t.cc, sms_ready: t.smsReady, whatsapp_ready: t.waReady },
      push: { configured: p.ok, source: p.source, vapid_public: p.pub, vapid_private_set: Boolean(p.priv), subject: p.subject, subscriptions: subs ?? 0 },
    });
  });

  // --- Enregistrement des réglages ---
  app.put('/api/admin/integrations/:key', async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const key = req.params.key as Key;
    if (!['smtp', 'twilio', 'push'].includes(key)) return res.status(404).json({ error: 'Intégration inconnue.' });
    const b = req.body || {};
    const { data: row } = await ctx.admin.from('integration_settings').select('value').eq('key', key).maybeSingle();
    const prev: Settings = (row?.value as Settings) || {};
    const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    let next: Settings = { ...prev };

    if (key === 'smtp') {
      const port = Number(b.port);
      if (b.port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)) return res.status(400).json({ error: 'Port invalide.' });
      const fromEmail = str(b.from_email, 254);
      if (fromEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail)) return res.status(400).json({ error: 'Adresse expéditeur invalide.' });
      next = { ...prev, host: str(b.host), port: port || prev.port || 587, user: str(b.user), from_email: fromEmail, from_name: str(b.from_name, 80) };
      if (str(b.pass, 300)) next.pass = str(b.pass, 300); // champ vide = on conserve l'ancien secret
    } else if (key === 'twilio') {
      const sid = str(b.account_sid);
      if (sid && !/^AC[0-9a-fA-F]{32}$/.test(sid)) return res.status(400).json({ error: 'Account SID invalide (il commence par AC et compte 34 caractères).' });
      next = { ...prev, account_sid: sid, sms_from: str(b.sms_from, 40), messaging_service_sid: str(b.messaging_service_sid, 40), whatsapp_from: str(b.whatsapp_from, 40), default_country_code: str(b.default_country_code, 4).replace(/\D/g, '') || '229' };
      if (str(b.auth_token, 100)) next.auth_token = str(b.auth_token, 100);
    } else {
      next = { ...prev, subject: str(b.subject, 120) };
    }
    const { error } = await ctx.admin.from('integration_settings').upsert({ key, value: next, updated_by: ctx.user.id, updated_at: new Date().toISOString() });
    if (error) return res.status(500).json({ error: `${error.message} (la migration 0009 est-elle appliquée ?)` });
    cache = null;
    res.json({ ok: true });
  });

  app.delete('/api/admin/integrations/:key', async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const key = req.params.key;
    if (!['smtp', 'twilio', 'push'].includes(key)) return res.status(404).json({ error: 'Intégration inconnue.' });
    await ctx.admin.from('integration_settings').delete().eq('key', key);
    if (key === 'push') await ctx.admin.from('push_subscriptions').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    cache = null;
    res.json({ ok: true });
  });

  // --- Tests ---
  app.post('/api/admin/integrations/smtp/test', rateLimit('smtp-test', 10, 3600_000), async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const to = String(req.body?.to || ctx.user.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    const transport = await getMailTransport();
    if (!transport) return res.status(400).json({ error: 'SMTP non configuré.' });
    try {
      await transport.verify();
      await transport.sendMail({ from: await getMailFromHeader(), to, subject: 'Test SMTP Daheemo', html: '<p>Ce message confirme que l\'envoi d\'e-mails depuis <strong>Daheemo</strong> fonctionne.</p>' });
      res.json({ ok: true, message: `E-mail de test envoyé à ${to}.` });
    } catch (e: any) {
      res.status(502).json({ error: `Échec SMTP : ${e?.message || 'erreur inconnue'}` });
    }
  });

  app.post('/api/admin/integrations/twilio/test', rateLimit('twilio-test', 10, 3600_000), async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const channel = req.body?.channel === 'whatsapp' ? 'whatsapp' : 'sms';
    const to = String(req.body?.to || '').trim();
    if (!to) return res.status(400).json({ error: 'Numéro destinataire requis.' });
    try {
      const r = await sendTwilio(channel, to, 'Test Daheemo : la connexion Twilio fonctionne.');
      await logMessage({ channel, recipient: to, preview: 'Test Twilio', status: 'sent', provider_id: r.sid, sender_id: ctx.user.id });
      res.json({ ok: true, message: `Message ${channel === 'sms' ? 'SMS' : 'WhatsApp'} envoyé (${r.status}).` });
    } catch (e: any) {
      await logMessage({ channel, recipient: to, preview: 'Test Twilio', status: 'failed', error: e?.message, sender_id: ctx.user.id });
      res.status(502).json({ error: e?.message || 'Échec Twilio.' });
    }
  });

  app.post('/api/admin/push/generate-keys', async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const keys = webpush.generateVAPIDKeys();
    const { data: row } = await ctx.admin.from('integration_settings').select('value').eq('key', 'push').maybeSingle();
    const prev: Settings = (row?.value as Settings) || {};
    const { error } = await ctx.admin.from('integration_settings').upsert({ key: 'push', value: { ...prev, vapid_public: keys.publicKey, vapid_private: keys.privateKey }, updated_by: ctx.user.id, updated_at: new Date().toISOString() });
    if (error) return res.status(500).json({ error: `${error.message} (la migration 0009 est-elle appliquée ?)` });
    // De nouvelles clés rendent les anciens abonnements inutilisables.
    await ctx.admin.from('push_subscriptions').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    cache = null;
    res.json({ ok: true, vapid_public: keys.publicKey });
  });

  // --- Côté utilisateur : abonnement push ---
  app.get('/api/push/public-key', async (_req, res) => {
    const c = await getPushConfig();
    res.json({ key: c.ok ? c.pub : null });
  });

  app.post('/api/push/subscribe', rateLimit('push-sub', 30, 3600_000), async (req, res) => {
    const ctx = await bearerUser(req);
    if (!ctx) return res.status(401).json({ error: 'Connexion requise.' });
    const sub = req.body?.subscription;
    const endpoint = String(sub?.endpoint || '');
    const p256dh = String(sub?.keys?.p256dh || '');
    const auth = String(sub?.keys?.auth || '');
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth) return res.status(400).json({ error: 'Abonnement invalide.' });
    const { error } = await ctx.admin.from('push_subscriptions').upsert(
      { user_id: ctx.user.id, endpoint, p256dh, auth, user_agent: String(req.headers['user-agent'] || '').slice(0, 200) },
      { onConflict: 'endpoint' }
    );
    if (error) return res.status(500).json({ error: error.message });
    res.json({ ok: true });
  });

  app.post('/api/push/unsubscribe', async (req, res) => {
    const ctx = await bearerUser(req);
    if (!ctx) return res.status(401).json({ error: 'Connexion requise.' });
    await ctx.admin.from('push_subscriptions').delete().eq('user_id', ctx.user.id).eq('endpoint', String(req.body?.endpoint || ''));
    res.json({ ok: true });
  });

  // --- Propriétaire : SMS / WhatsApp automatique vers un de SES locataires ---
  app.post('/api/messages/send', rateLimit('owner-msg', 40, 3600_000), async (req, res) => {
    const ctx = await bearerUser(req);
    if (!ctx) return res.status(401).json({ error: 'Connexion requise.' });
    const channel = req.body?.channel === 'whatsapp' ? 'whatsapp' : req.body?.channel === 'sms' ? 'sms' : null;
    const body = String(req.body?.body || '').trim();
    const tenantId = String(req.body?.tenant_id || '');
    if (!channel || !body || body.length > 480 || !tenantId) return res.status(400).json({ error: 'Paramètres invalides.' });
    const { data: tenant } = await ctx.admin.from('tenants').select('id, phone, user_id').eq('id', tenantId).maybeSingle();
    if (!tenant || tenant.user_id !== ctx.user.id || !tenant.phone) return res.status(403).json({ error: 'Locataire introuvable.' });
    try {
      const r = await sendTwilio(channel, tenant.phone, body);
      await logMessage({ channel, recipient: tenant.phone, preview: body, status: 'sent', provider_id: r.sid, sender_id: ctx.user.id });
      res.json({ ok: true });
    } catch (e: any) {
      await logMessage({ channel, recipient: tenant.phone, preview: body, status: 'failed', error: e?.message, sender_id: ctx.user.id });
      res.status(502).json({ error: e?.message || 'Envoi impossible.' });
    }
  });

  // Indique au navigateur quels envois automatiques sont disponibles (sans rien révéler).
  app.get('/api/messages/capabilities', async (req, res) => {
    const ctx = await bearerUser(req);
    if (!ctx) return res.status(401).json({ error: 'Connexion requise.' });
    const t = await getTwilioConfig();
    res.json({ sms: t.smsReady, whatsapp: t.waReady });
  });

  // --- Superadmin : envoi d'une communication à des utilisateurs ---
  app.post('/api/admin/communications/send', rateLimit('broadcast', 20, 3600_000), async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const channel = String(req.body?.channel || '');
    const audience = String(req.body?.audience || 'all');
    const message = String(req.body?.message || '').trim();
    const subject = String(req.body?.subject || '').trim().replace(/[\r\n]+/g, ' ').slice(0, 150);
    const url = String(req.body?.url || '/dashboard');
    if (!['email', 'sms', 'whatsapp', 'push'].includes(channel)) return res.status(400).json({ error: 'Canal invalide.' });
    if (!message || message.length > (channel === 'email' ? 5000 : 480)) return res.status(400).json({ error: channel === 'email' ? 'Message requis (5000 caractères max).' : 'Message requis (480 caractères max).' });
    if (channel === 'email' && !subject) return res.status(400).json({ error: "Objet de l'e-mail requis." });
    if (channel === 'push' && !/^\/[^\s]*$/.test(url)) return res.status(400).json({ error: 'Lien interne invalide (ex. /dashboard).' });

    let q = ctx.admin.from('profiles').select('id, email, phone, full_name, role').eq('is_suspended', false).neq('role', 'superadmin').limit(1000);
    if (audience === 'one') {
      const uid = String(req.body?.userId || '');
      if (!uid) return res.status(400).json({ error: 'Utilisateur requis.' });
      q = ctx.admin.from('profiles').select('id, email, phone, full_name, role').eq('id', uid).limit(1);
    } else if (audience !== 'all') return res.status(400).json({ error: 'Audience invalide.' });
    const { data: people, error: pe } = await q;
    if (pe) return res.status(500).json({ error: pe.message });
    const list = people || [];
    if (!list.length) return res.status(400).json({ error: 'Aucun destinataire.' });

    const { data: camp } = await ctx.admin.from('communication_campaigns').insert({ created_by: ctx.user.id, channel, audience, subject: subject || null, body: message, total: list.length }).select('id').single();
    const campaignId = camp?.id as string | undefined;
    let sent = 0, failed = 0;
    let firstError = '';
    const fail = (e: any) => { failed++; if (!firstError) firstError = e?.message || String(e); };

    try {
      if (channel === 'email') {
        const transport = await getMailTransport();
        if (!transport) return res.status(400).json({ error: 'SMTP non configuré.' });
        const from = await getMailFromHeader();
        for (const p of list) {
          if (!p.email) { fail(new Error('e-mail manquant')); continue; }
          try {
            await transport.sendMail({ from, to: p.email, subject, html: `<p>Bonjour ${escapeHtml(p.full_name || '')},</p><p>${escapeHtml(message).replace(/\n/g, '<br>')}</p><p>L'équipe Daheemo</p>` });
            sent++;
            await logMessage({ channel, recipient: p.email, preview: subject, status: 'sent', sender_id: ctx.user.id, campaign_id: campaignId });
          } catch (e: any) {
            fail(e);
            await logMessage({ channel, recipient: p.email, preview: subject, status: 'failed', error: e?.message, sender_id: ctx.user.id, campaign_id: campaignId });
          }
        }
      } else if (channel === 'sms' || channel === 'whatsapp') {
        for (const p of list) {
          if (!p.phone) { fail(new Error('numéro manquant')); continue; }
          try {
            const r = await sendTwilio(channel, p.phone, message);
            sent++;
            await logMessage({ channel, recipient: p.phone, preview: message, status: 'sent', provider_id: r.sid, sender_id: ctx.user.id, campaign_id: campaignId });
          } catch (e: any) {
            fail(e);
            await logMessage({ channel, recipient: p.phone, preview: message, status: 'failed', error: e?.message, sender_id: ctx.user.id, campaign_id: campaignId });
          }
        }
      } else {
        const ids = list.map((p) => p.id);
        const { data: subs } = await ctx.admin.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', ids);
        if (!subs?.length) return res.status(400).json({ error: "Aucun appareil n'a activé les notifications pour cette audience." });
        const r = await sendPushTo(subs, { title: subject || 'Daheemo', body: message, url });
        sent = r.sent; failed = r.failed;
        await logMessage({ channel, recipient: `${new Set(subs.map((s) => s.user_id)).size} utilisateur(s)`, preview: message, status: sent ? 'sent' : 'failed', error: sent ? undefined : 'aucun envoi réussi', sender_id: ctx.user.id, campaign_id: campaignId });
      }
    } catch (e: any) {
      fail(e);
    }
    if (campaignId) await ctx.admin.from('communication_campaigns').update({ sent, failed }).eq('id', campaignId);
    res.json({ ok: failed === 0 || sent > 0, total: list.length, sent, failed, firstError });
  });

  app.get('/api/admin/communications/history', async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const [c, m] = await Promise.all([
      ctx.admin.from('communication_campaigns').select('*').order('created_at', { ascending: false }).limit(30),
      ctx.admin.from('message_logs').select('*').order('created_at', { ascending: false }).limit(60),
    ]);
    res.json({ campaigns: c.data || [], messages: m.data || [] });
  });

  // --- Gestion des données ---
  app.get('/api/admin/data/overview', async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const out = await Promise.all(DATA_TABLES.map(async (t) => {
      const { count, error } = await ctx.admin.from(t).select('*', { count: 'exact', head: true });
      return { table: t, count: error ? null : count ?? 0, missing: Boolean(error) };
    }));
    res.json({ tables: out });
  });

  app.get('/api/admin/data/export', rateLimit('export', 30, 3600_000), async (req, res) => {
    const ctx = await requireSuperAdmin(req, res); if (!ctx) return;
    const table = String(req.query.table || '');
    const format = req.query.format === 'json' ? 'json' : 'csv';
    if (!(DATA_TABLES as readonly string[]).includes(table)) return res.status(400).json({ error: 'Table non exportable.' });
    const rows: any[] = [];
    for (let from = 0; from < 50000; from += 1000) {
      const { data, error } = await ctx.admin.from(table).select('*').range(from, from + 999);
      if (error) return res.status(500).json({ error: error.message });
      rows.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    const stripped = rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !HIDDEN_COLUMNS.has(k))));
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Disposition', `attachment; filename="daheemo-${table}-${stamp}.${format}"`);
    if (format === 'json') {
      res.type('application/json').send(JSON.stringify(stripped, null, 2));
    } else {
      const cols = Array.from(new Set(stripped.flatMap((r) => Object.keys(r))));
      const csv = [cols.join(';'), ...stripped.map((r) => cols.map((c) => csvCell((r as any)[c])).join(';'))].join('\r\n');
      res.type('text/csv; charset=utf-8').send('﻿' + csv);
    }
  });
}
