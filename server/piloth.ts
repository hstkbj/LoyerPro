import type express from 'express';
import { canonicalPhone } from './phoneUtil.js';
import {
  getAdmin, escapeHtml, getMailTransport, getMailFromHeader, getTwilioConfig, sendTwilio, toE164, pushToUser, logMessage,
} from './integrations.js';

// ------------------------------------------------------------------
// Daheemo Piloth : invitation du locataire par lien (sans compte), espace « Mes quittances »,
// paiement du loyer en ligne (FedaPay) et rappels automatiques J-3 → J+3.
// ------------------------------------------------------------------

type Rate = (name: string, max: number, windowMs: number) => express.RequestHandler;
type FedaCfg = () => { secret: string; isConfigured: boolean; isSandbox: boolean; baseUrl: string };

const baseUrl = () => (process.env.APP_URL || process.env.VITE_SITE_URL || 'https://daheemo.com').trim().replace(/\/+$/, '');
const TOKEN_RE = /^[0-9a-f]{64}$/;
const PAID_STATUSES = ['received', 'completed', 'paid'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const fcfa = (n: number) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')} FCFA`;
const monthLabel = (p: string) => { const [y, m] = p.split('-').map(Number); return `${MOIS[(m || 1) - 1]} ${y}`; };

/** Date du jour au Bénin (UTC+1). */
function beninToday() {
  const n = new Date(Date.now() + 3600 * 1000);
  return { y: n.getUTCFullYear(), m: n.getUTCMonth(), d: n.getUTCDate() };
}
const periodOf = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`;

/** Mois dus (loyer restant à payer) depuis le début du contrat jusqu'au mois en cours. */
function computeDueMonths(contract: any, payments: any[]) {
  const today = beninToday();
  const start = new Date(contract.start_date);
  let y = start.getUTCFullYear(), m = start.getUTCMonth();
  const paid = new Map<string, number>();
  for (const p of payments) {
    if (p.kind && p.kind !== 'rent') continue;
    if (!PAID_STATUSES.includes(String(p.status))) continue;
    paid.set(p.period_month, (paid.get(p.period_month) || 0) + Number(p.amount || 0));
  }
  const out: { period: string; label: string; amount: number }[] = [];
  const rent = Number(contract.rent_amount) || 0;
  let guard = 0;
  while ((y < today.y || (y === today.y && m <= today.m)) && guard++ < 240) {
    const per = periodOf(y, m);
    const left = rent - (paid.get(per) || 0);
    if (left > 0) out.push({ period: per, label: monthLabel(per), amount: left });
    m++; if (m > 11) { m = 0; y++; }
  }
  return out;
}

async function loadTenantByToken(admin: any, token: string) {
  if (!TOKEN_RE.test(token)) return null;
  const { data: tenant } = await admin.from('tenants').select('id, user_id, full_name, phone, email, pay_online, access_token').eq('access_token', token).maybeSingle();
  if (!tenant) return null;
  const { data: contract } = await admin.from('contracts')
    .select('id, user_id, property_id, rent_amount, start_date, payment_day, status, property:properties(title, city, neighborhood, address)')
    .eq('tenant_id', tenant.id).eq('status', 'active').order('start_date', { ascending: false }).limit(1).maybeSingle();
  const { data: owner } = await admin.from('profiles').select('full_name, agency_name, phone').eq('id', tenant.user_id).maybeSingle();
  return { tenant, contract, owner };
}

async function notifyOwnerSide(admin: any, property: any, userId: string, title: string, body: string, ownerUrl: string, managerUrl: string) {
  const targets: { id: string; url: string }[] = [{ id: userId, url: ownerUrl }];
  if (property?.management_mode === 'managed') {
    const { data: gs } = await admin.from('profiles').select('id').eq('role', 'gestionnaire').eq('is_suspended', false);
    for (const g of gs || []) targets.push({ id: g.id, url: managerUrl });
  }
  for (const t of targets) {
    await admin.from('notifications').insert({ user_id: t.id, title, body, url: t.url });
    try { await pushToUser(t.id, title, body, t.url); } catch { /* le push est facultatif */ }
  }
}

/** Enregistre (une seule fois) les paiements d'une transaction FedaPay approuvée et génère les quittances. */
export async function recordRentFromTransaction(tx: any): Promise<{ recorded: boolean; reason?: string }> {
  const admin = getAdmin();
  if (!admin) return { recorded: false, reason: 'db' };
  const meta = tx?.custom_metadata || {};
  if (meta.kind !== 'rent') return { recorded: false, reason: 'not_rent' };
  if (String(tx?.status) !== 'approved') return { recorded: false, reason: 'not_approved' };
  const ref = `fedapay_${tx.id}`;
  const { data: dup } = await admin.from('payments').select('id').eq('reference', ref).limit(1);
  if (dup?.length) return { recorded: false, reason: 'already' };

  const periods = String(meta.periods || '').split(',').filter(Boolean);
  const amounts = String(meta.amounts || '').split(',').map(Number);
  if (!meta.contract_id || !periods.length || periods.length !== amounts.length) return { recorded: false, reason: 'meta' };
  const sum = amounts.reduce((a, b) => a + b, 0);
  if (Math.round(sum) !== Math.round(Number(tx.amount))) return { recorded: false, reason: 'amount' };

  const items = periods.map((period, i) => ({ kind: 'rent', period, amount: amounts[i] }));
  const today = beninToday();
  const date = `${today.y}-${String(today.m + 1).padStart(2, '0')}-${String(today.d).padStart(2, '0')}`;
  const { error } = await admin.rpc('_record_payments', { p_contract: meta.contract_id, p_items: items, p_date: date, p_method: 'fedapay', p_reference: ref });
  if (error) { console.error('[piloth] enregistrement du paiement en ligne', error.message); return { recorded: false, reason: 'db_error' }; }

  try {
    const { data: c } = await admin.from('contracts').select('user_id, property:properties(title, management_mode), tenant:tenants(full_name)').eq('id', meta.contract_id).maybeSingle();
    if (c) {
      await notifyOwnerSide(admin, (c as any).property, (c as any).user_id, 'Paiement en ligne reçu',
        `${(c as any).tenant?.full_name || 'Un locataire'} a payé ${fcfa(sum)} (${periods.map(monthLabel).join(', ')}).`, '/dashboard/receipts', '/gestion/receipts');
    }
  } catch { /* notification non bloquante */ }
  return { recorded: true };
}

export function registerPilothRoutes(app: express.Express, rateLimit: Rate, getFedaPayConfig: FedaCfg) {
  // ---------- Page d'invitation (publique) ----------
  app.get('/api/invitation/:token', rateLimit('invite-info', 60, 600_000), async (req, res) => {
    const admin = getAdmin(); if (!admin) return res.status(503).json({ error: 'Service indisponible.' });
    const token = String(req.params.token);
    if (!TOKEN_RE.test(token)) return res.status(404).json({ error: 'Lien invalide.' });
    const { data: inv } = await admin.from('tenant_invitations')
      .select('id, label, rent_amount, capacity, active, expires_at, user_id, property:properties(title, city, neighborhood)')
      .eq('token', token).maybeSingle();
    if (!inv || !inv.active || new Date(inv.expires_at).getTime() < Date.now()) return res.status(404).json({ error: "Ce lien d'invitation n'est plus valide." });
    const { count } = await admin.from('tenant_join_requests').select('id', { count: 'exact', head: true }).eq('invitation_id', inv.id).in('status', ['pending', 'approved']);
    const { data: owner } = await admin.from('profiles').select('full_name, agency_name').eq('id', inv.user_id).maybeSingle();
    const remaining = Math.max(0, inv.capacity - (count || 0));
    const p: any = inv.property || {};
    res.json({
      invitation_id: inv.id, label: inv.label, rent_amount: inv.rent_amount, remaining,
      owner_name: owner?.agency_name || owner?.full_name || 'Votre bailleur',
      property_title: p.title || '', location: [p.neighborhood, p.city].filter(Boolean).join(', '),
    });
  });

  app.post('/api/invitation/:token/join', rateLimit('invite-join', 8, 3600_000), async (req, res) => {
    const admin = getAdmin(); if (!admin) return res.status(503).json({ error: 'Service indisponible.' });
    const token = String(req.params.token);
    if (!TOKEN_RE.test(token)) return res.status(404).json({ error: 'Lien invalide.' });
    const b = req.body || {};
    const full_name = String(b.full_name || '').trim().replace(/\s+/g, ' ');
    const phone = String(b.phone || '').trim();
    const email = String(b.email || '').trim().toLowerCase();
    const profession = String(b.profession || '').trim();
    const move_in = String(b.move_in_date || '');
    const doc = String(b.doc_path || '');
    if (full_name.length < 3 || full_name.length > 120) return res.status(400).json({ error: 'Nom et prénom requis.' });
    if (!toE164(phone, '229')) return res.status(400).json({ error: 'Numéro de téléphone invalide.' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Adresse e-mail invalide.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(move_in) || Number.isNaN(Date.parse(move_in))) return res.status(400).json({ error: "Date d'entrée invalide." });
    if (new Date(move_in).getUTCFullYear() < 2000) return res.status(400).json({ error: "Date d'entrée invalide." });

    const { data: inv } = await admin.from('tenant_invitations').select('id, user_id, label, property:properties(title, management_mode)').eq('token', token).maybeSingle();
    if (!inv) return res.status(404).json({ error: "Ce lien d'invitation n'est plus valide." });
    if (!doc.startsWith(`pending/${inv.id}/`) || doc.includes('..')) return res.status(400).json({ error: "La pièce d'identité est requise." });

    const password = String(b.password || '');
    if (password.length < 8) return res.status(400).json({ error: 'Choisissez un mot de passe de 8 caractères minimum.' });

    // Le locataire reçoit automatiquement un compte (connexion : téléphone + mot de passe).
    const key = canonicalPhone(phone);
    if (!/^\d{8}$/.test(key)) return res.status(400).json({ error: 'Numéro de téléphone invalide (numéro béninois à 8 chiffres).' });
    const login_email = `tenant-${key}@tenants.daheemo.com`;
    const created = await admin.auth.admin.createUser({
      email: login_email, password, email_confirm: true,
      user_metadata: { full_name, phone: toE164(phone, '229') || phone },
    });
    if (created.error || !created.data?.user) {
      const dup = /already|registered|exists/i.test(created.error?.message || '');
      return res.status(dup ? 409 : 400).json({ error: dup ? 'Un compte existe déjà avec ce numéro. Connectez-vous à votre espace locataire.' : (created.error?.message || 'Création du compte impossible.') });
    }
    const accountId = created.data.user.id;
    const { error: pe } = await admin.from('profiles').upsert({
      id: accountId, email: login_email, full_name, phone: toE164(phone, '229') || phone, role: 'tenant', is_suspended: false,
    }, { onConflict: 'id' });
    if (pe) {
      await admin.auth.admin.deleteUser(accountId);
      console.error('[piloth] profil locataire', pe.message);
      const outdated = /profiles_role_check|violates check constraint/i.test(pe.message);
      return res.status(500).json({ error: outdated
        ? "Création du compte impossible : la base de données n'est pas à jour (migration 0019 à appliquer). Prévenez l'administrateur."
        : `Création du compte impossible : ${pe.message}` });
    }
    await admin.from('subscriptions').delete().eq('user_id', accountId);

    const { error } = await admin.rpc('submit_tenant_join', {
      p_token: token, p_full_name: full_name, p_phone: phone, p_email: email, p_profession: profession,
      p_move_in: move_in, p_pay_online: Boolean(b.pay_online), p_doc_path: doc, p_account_id: accountId,
    });
    if (error) {
      await admin.auth.admin.deleteUser(accountId);
      console.error('[piloth] submit_tenant_join', error.message);
      const outdated = /submit_tenant_join|schema cache|p_account_id/i.test(error.message);
      return res.status(400).json({ error: outdated ? "Envoi impossible : la base de données n'est pas à jour (migration 0019 à appliquer)." : error.message.replace(/^.*?:\s*/, '') });
    }

    try {
      await notifyOwnerSide(admin, inv.property, inv.user_id, 'Nouveau locataire à valider',
        `${full_name} a rempli l'invitation « ${inv.label} ». Vérifiez sa pièce d'identité puis validez.`, '/dashboard/invitations', '/gestion/invitations');
    } catch { /* non bloquant */ }
    res.json({ ok: true, login_email });
  });

  // ---------- Espace locataire sans compte ----------
  app.get('/api/tenant-space/:token', rateLimit('tenant-space', 60, 600_000), async (req, res) => {
    const admin = getAdmin(); if (!admin) return res.status(503).json({ error: 'Service indisponible.' });
    const ctx = await loadTenantByToken(admin, String(req.params.token));
    if (!ctx) return res.status(404).json({ error: 'Lien invalide.' });
    const { tenant, contract, owner } = ctx;
    const { data: receipts } = await admin.from('receipts')
      .select('id, number, kind, label, period_month, amount, paid_at, method, created_at')
      .eq('tenant_id', tenant.id).order('period_month', { ascending: false }).order('created_at', { ascending: false }).limit(500);
    let unitLabel: string | null = null;
    try {
      const { data: jr } = await admin.from('tenant_join_requests').select('invitation:tenant_invitations(label)').eq('tenant_id', tenant.id).eq('status', 'approved').order('decided_at', { ascending: false }).limit(1).maybeSingle();
      unitLabel = (jr as any)?.invitation?.label || null;
    } catch { /* repli : titre du bien */ }
    let due: any[] = [];
    if (contract) {
      const { data: pays } = await admin.from('payments').select('period_month, amount, status, kind').eq('contract_id', contract.id);
      due = computeDueMonths(contract, pays || []);
    }
    res.json({
      tenant: { full_name: tenant.full_name, pay_online: tenant.pay_online },
      owner: { name: owner?.agency_name || owner?.full_name || '', phone: owner?.phone || '' },
      property: contract ? { title: (contract as any).property?.title, address: [(contract as any).property?.address, (contract as any).property?.neighborhood, (contract as any).property?.city].filter(Boolean).join(', ') } : null,
      rent_amount: contract?.rent_amount ?? null, unit_label: unitLabel,
      due, receipts: receipts || [],
    });
  });

  // ---------- Compte locataire connecté : logement, propriétaire, informations personnelles ----------
  app.get('/api/me/tenant', rateLimit('me-tenant', 120, 600_000), async (req, res) => {
    const admin = getAdmin(); if (!admin) return res.status(503).json({ error: 'Service indisponible.' });
    const jwt = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!jwt) return res.status(401).json({ error: 'Connexion requise.' });
    const { data: u } = await admin.auth.getUser(jwt);
    const uid = u?.user?.id; if (!uid) return res.status(401).json({ error: 'Session expirée.' });
    const { data: me } = await admin.from('profiles').select('id, role, full_name, phone').eq('id', uid).maybeSingle();
    if (!me || me.role !== 'tenant') return res.status(403).json({ error: 'Accès réservé aux locataires.' });

    const { data: reqRow } = await admin.from('tenant_join_requests')
      .select('id, status, full_name, phone, email, profession, move_in_date, pay_online, invitation_id, property_id, user_id, tenant_id, created_at')
      .eq('account_id', uid).order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!reqRow) return res.json({ profile: { full_name: me.full_name, phone: me.phone }, status: 'none' });

    const { data: inv } = await admin.from('tenant_invitations').select('lot_id, label, rent_amount').eq('id', reqRow.invitation_id).maybeSingle();
    const { data: lot } = inv?.lot_id ? await admin.from('rental_lots').select('kind, rooms, rent_amount, charges_amount, due_day, label').eq('id', inv.lot_id).maybeSingle() : { data: null as any };
    const { data: prop } = await admin.from('properties').select('title, type, city, neighborhood, address').eq('id', reqRow.property_id).maybeSingle();
    const { data: owner } = await admin.from('profiles').select('full_name, agency_name, phone, email').eq('id', reqRow.user_id).maybeSingle();

    let access_token: string | null = null;
    if (reqRow.status === 'approved' && reqRow.tenant_id) {
      const { data: t } = await admin.from('tenants').select('access_token').eq('id', reqRow.tenant_id).maybeSingle();
      access_token = t?.access_token || null;
    }
    const ownerEmail = owner?.email && !/@(agents|owners|tenants)\.daheemo\.com$/i.test(owner.email) ? owner.email : '';
    res.json({
      status: reqRow.status,
      profile: { full_name: reqRow.full_name, phone: reqRow.phone, email: reqRow.email || '', profession: reqRow.profession || '', move_in_date: reqRow.move_in_date, pay_online: reqRow.pay_online },
      housing: {
        label: lot?.label || inv?.label || '', kind: lot?.kind || '', rooms: lot?.rooms ?? null,
        rent: lot ? Number(lot.rent_amount) : Number(inv?.rent_amount || 0), charges: lot ? Number(lot.charges_amount) : 0,
        total: Number(inv?.rent_amount || 0), due_day: lot?.due_day ?? 5,
        property_title: prop?.title || '', property_type: prop?.type || '', neighborhood: prop?.neighborhood || '', city: prop?.city || '', address: prop?.address || '',
      },
      owner: { name: owner?.agency_name || owner?.full_name || '', full_name: owner?.full_name || '', phone: owner?.phone || '', email: ownerEmail },
      access_token,
    });
  });

  // ---------- Paiement en ligne du loyer ----------
  app.post('/api/pay/:token/start', rateLimit('pay-start', 15, 3600_000), async (req, res) => {
    const admin = getAdmin(); if (!admin) return res.status(503).json({ error: 'Service indisponible.' });
    const token = String(req.params.token);
    const ctx = await loadTenantByToken(admin, token);
    if (!ctx || !ctx.contract) return res.status(404).json({ error: 'Lien invalide.' });
    const { tenant, contract } = ctx;
    const wanted: string[] = Array.isArray(req.body?.periods) ? req.body.periods.map(String) : [];
    const { data: pays } = await admin.from('payments').select('period_month, amount, status, kind').eq('contract_id', contract.id);
    const due = computeDueMonths(contract, pays || []);
    const chosen = due.filter((d) => wanted.includes(d.period));
    if (!chosen.length) return res.status(400).json({ error: 'Choisissez au moins un mois à payer.' });
    const total = chosen.reduce((a, d) => a + d.amount, 0);

    const { secret, isConfigured, baseUrl: api } = getFedaPayConfig();
    if (!isConfigured) {
      return res.json({ simulated: true, notice: "Le paiement en ligne n'est pas encore activé sur cette plateforme (clé FedaPay absente)." });
    }
    try {
      const name = String(tenant.full_name).split(' ');
      const r = await fetch(`${api}/v1/transactions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: `Loyer ${chosen.map((c) => c.label).join(', ')}`.slice(0, 200),
          amount: total, currency: { iso: 'XOF' },
          callback_url: `${baseUrl()}/payer/${token}`,
          custom_metadata: { kind: 'rent', contract_id: contract.id, periods: chosen.map((c) => c.period).join(','), amounts: chosen.map((c) => c.amount).join(',') },
          customer: { firstname: name[0] || 'Locataire', lastname: name.slice(1).join(' ') || 'Daheemo', ...(tenant.email ? { email: tenant.email } : {}) },
        }),
      });
      const j: any = await r.json().catch(() => null);
      const tx = j?.['v1/transaction'] || j;
      if (!r.ok || !tx?.id) return res.status(502).json({ error: 'Le paiement en ligne est momentanément indisponible.' });
      const t = await fetch(`${api}/v1/transactions/${tx.id}/token`, { method: 'POST', headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' } });
      const tj: any = await t.json().catch(() => null);
      if (!t.ok || !tj?.url) return res.status(502).json({ error: 'Le paiement en ligne est momentanément indisponible.' });
      res.json({ url: tj.url, amount: total });
    } catch (e: any) {
      console.error('[piloth] pay/start', e?.message);
      res.status(502).json({ error: 'Le paiement en ligne est momentanément indisponible.' });
    }
  });

  app.get('/api/pay/:token/verify', rateLimit('pay-verify', 40, 600_000), async (req, res) => {
    const admin = getAdmin(); if (!admin) return res.status(503).json({ error: 'Service indisponible.' });
    const ctx = await loadTenantByToken(admin, String(req.params.token));
    if (!ctx || !ctx.contract) return res.status(404).json({ error: 'Lien invalide.' });
    const txId = String(req.query.tx || '').replace(/\D/g, '');
    if (!txId) return res.status(400).json({ error: 'Transaction inconnue.' });
    const { secret, isConfigured, baseUrl: api } = getFedaPayConfig();
    if (!isConfigured) return res.json({ status: 'unknown', simulated: true });
    try {
      const r = await fetch(`${api}/v1/transactions/${txId}`, { headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' } });
      const j: any = await r.json().catch(() => null);
      const tx = j?.['v1/transaction'] || j;
      if (!r.ok || !tx) return res.status(502).json({ error: 'Vérification impossible pour le moment.' });
      // La transaction doit concerner le contrat de CE locataire.
      if (tx.custom_metadata?.contract_id !== ctx.contract.id) return res.status(403).json({ error: 'Transaction non reconnue.' });
      const rec = await recordRentFromTransaction(tx);
      res.json({ status: tx.status, recorded: rec.recorded || rec.reason === 'already' });
    } catch (e: any) {
      console.error('[piloth] pay/verify', e?.message);
      res.status(502).json({ error: 'Vérification impossible pour le moment.' });
    }
  });
}

// ------------------------------------------------------------------
// Rappels : 3 avant (J-3, J-2, J-1) et 3 après (J+1, J+2, J+3) l'échéance, avec le lien de paiement,
// pour les locataires qui ont choisi le paiement en ligne ET ont déjà commencé à payer leur loyer.
// ------------------------------------------------------------------
const REMINDER_KINDS: Record<number, string> = { [-3]: 'before_3', [-2]: 'before_2', [-1]: 'before_1', 1: 'after_1', 2: 'after_2', 3: 'after_3' };

export async function runPilothReminders(): Promise<{ sent: number; skipped: number; failed: number; handled: Set<string> }> {
  const handled = new Set<string>();
  const out = { sent: 0, skipped: 0, failed: 0, handled };
  const admin = getAdmin(); if (!admin) return out;
  const today = beninToday();
  const today0 = Date.UTC(today.y, today.m, today.d);
  const lastDay = new Date(Date.UTC(today.y, today.m + 1, 0)).getUTCDate();
  const period = periodOf(today.y, today.m);

  const { data: contracts } = await admin.from('contracts')
    .select('id, user_id, property_id, rent_amount, payment_day, start_date, end_date, property:properties(title), tenant:tenants!inner(id, full_name, phone, email, pay_online, access_token)')
    .eq('status', 'active').eq('tenant.pay_online', true);
  if (!contracts?.length) return out;

  let transport: any = null; try { transport = await getMailTransport(); } catch { /* sans e-mail */ }
  const tw = await getTwilioConfig().catch(() => null);

  for (const c of contracts as any[]) {
    const t = c.tenant; if (!t) continue;
    const { data: pays } = await admin.from('payments').select('period_month, amount, status, kind').eq('contract_id', c.id);
    const rentPays = (pays || []).filter((p: any) => (!p.kind || p.kind === 'rent') && PAID_STATUSES.includes(String(p.status)));
    if (!rentPays.length) continue; // il n'a pas encore commencé à payer
    handled.add(c.id);
    if (new Date(c.start_date).getTime() > Date.UTC(today.y, today.m + 1, 0)) continue;
    if (c.end_date && new Date(c.end_date).getTime() < Date.UTC(today.y, today.m, 1)) continue;
    const paidThisMonth = rentPays.filter((p: any) => p.period_month === period).reduce((a: number, p: any) => a + Number(p.amount), 0);
    if (paidThisMonth >= Number(c.rent_amount)) continue;

    const dueDay = Math.min(c.payment_day ?? 5, lastDay);
    const diff = Math.round((Date.UTC(today.y, today.m, dueDay) - today0) / 86400000); // >0 : échéance à venir
    const kind = REMINDER_KINDS[-diff];
    if (!kind) continue;

    const link = `${baseUrl()}/payer/${t.access_token}`;
    const left = Number(c.rent_amount) - paidThisMonth;
    const when = `${String(dueDay).padStart(2, '0')}/${String(today.m + 1).padStart(2, '0')}/${today.y}`;
    const sentence = diff > 0
      ? `Votre loyer de ${monthLabel(period)} (${fcfa(left)}) est à régler pour le ${when}${diff === 1 ? ', c\'est demain' : ` (dans ${diff} jours)`}.`
      : `Votre loyer de ${monthLabel(period)} (${fcfa(left)}), prévu le ${when}, n'est pas encore réglé (${-diff} jour${-diff > 1 ? 's' : ''} de retard).`;
    const subject = diff > 0 ? `Rappel : loyer de ${monthLabel(period)}` : `Loyer de ${monthLabel(period)} en retard`;

    // E-mail
    if (transport && t.email) {
      const { error: ie } = await admin.from('payment_reminders').insert({ user_id: c.user_id, contract_id: c.id, tenant_id: t.id, channel: 'email', kind, period_month: period, automatic: true });
      if (ie) out.skipped++;
      else {
        try {
          await transport.sendMail({
            from: await getMailFromHeader(), to: t.email, subject,
            html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1F2937"><p>Bonjour ${escapeHtml(t.full_name)},</p><p>${escapeHtml(sentence)}</p><p><a href="${escapeHtml(link)}" style="display:inline-block;background:#EA5D6E;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Payer mon loyer en ligne</a></p><p style="font-size:12px;color:#6B7280">Si vous avez déjà payé, ignorez ce message. Vos quittances sont disponibles sur le même lien.</p></div>`,
          });
          await logMessage({ channel: 'email', recipient: t.email, preview: subject, status: 'sent' });
          await admin.from('tenant_communications').insert({ user_id: c.user_id, tenant_id: t.id, property_id: c.property_id, kind: 'reminder', channel: 'email', content: `[Automatique] ${sentence}` });
          out.sent++;
        } catch (err: any) {
          await logMessage({ channel: 'email', recipient: t.email, preview: subject, status: 'failed', error: err?.message });
          await admin.from('payment_reminders').delete().eq('contract_id', c.id).eq('period_month', period).eq('kind', kind).eq('channel', 'email').eq('automatic', true);
          out.failed++;
        }
      }
    }
    // SMS (si Twilio est prêt)
    if (tw?.smsReady && t.phone) {
      const { error: ie } = await admin.from('payment_reminders').insert({ user_id: c.user_id, contract_id: c.id, tenant_id: t.id, channel: 'sms', kind, period_month: period, automatic: true });
      if (ie) out.skipped++;
      else {
        try {
          const r = await sendTwilio('sms', t.phone, `Daheemo : ${sentence} Payer : ${link}`);
          await logMessage({ channel: 'sms', recipient: t.phone, preview: sentence, status: 'sent', provider_id: r.sid });
          await admin.from('tenant_communications').insert({ user_id: c.user_id, tenant_id: t.id, property_id: c.property_id, kind: 'reminder', channel: 'sms', content: `[Automatique] ${sentence}` });
          out.sent++;
        } catch (err: any) {
          await logMessage({ channel: 'sms', recipient: t.phone, preview: sentence, status: 'failed', error: err?.message });
          await admin.from('payment_reminders').delete().eq('contract_id', c.id).eq('period_month', period).eq('kind', kind).eq('channel', 'sms').eq('automatic', true);
          out.failed++;
        }
      }
    }
  }
  return out;
}
