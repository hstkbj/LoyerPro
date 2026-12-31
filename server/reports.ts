import type express from 'express';
import { createHash, randomBytes } from 'crypto';
import { getAdmin, pushToUser } from './integrations.js';

// ------------------------------------------------------------------
// Rapports de gestion locative : calculés côté serveur à partir des fiches (aucune saisie),
// figés (instantané JSON + empreinte SHA-256), numérotés et vérifiables par QR code.
// ------------------------------------------------------------------

type Rate = (name: string, max: number, windowMs: number) => express.RequestHandler;
type Admin = NonNullable<ReturnType<typeof getAdmin>>;
const PAID = ['completed', 'received', 'paid'];
const CHARGE_CATS = ['eau', 'electricite', 'syndic', 'charges', 'assurance', 'taxe', 'impots'];
const KINDS_OWNER = ['annual', 'period', 'property', 'tenant', 'lease_end'];
const KINDS_TENANT = ['tenant_annual', 'tenant_period', 'lease_end'];
const MOIS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const num = (v: unknown) => Number(v) || 0;
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const fr = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
const monthKey = (iso: string) => iso.slice(0, 7);

export type ReportOpts = { kind: string; start: string; end: string; propertyId?: string | null; tenantId?: string | null; tenantAccountId?: string | null };

async function all(q: PromiseLike<{ data: any[] | null }>): Promise<any[]> { try { return (await q).data || []; } catch { return []; } }

export async function buildSnapshot(admin: Admin, ownerId: string, o: ReportOpts) {
  const audience = o.tenantAccountId ? 'tenant' : 'owner';
  const lim = 20000;
  const [owner] = await all(admin.from('profiles').select('full_name, agency_name').eq('id', ownerId).limit(1));
  let props = await all(admin.from('properties').select('*').eq('user_id', ownerId).limit(lim));
  let contracts = await all(admin.from('contracts').select('*').eq('user_id', ownerId).limit(lim));
  const tenantsAll = await all(admin.from('tenants').select('*').eq('user_id', ownerId).limit(lim));

  // Portée : un locataire, un bien, ou tout le patrimoine
  if (o.tenantId) contracts = contracts.filter((c) => c.tenant_id === o.tenantId);
  if (o.propertyId) contracts = contracts.filter((c) => c.property_id === o.propertyId);
  if (o.tenantId) { const ids = new Set(contracts.map((c) => c.property_id)); props = props.filter((p) => ids.has(p.id)); }
  if (o.propertyId) props = props.filter((p) => p.id === o.propertyId);
  const propIds = new Set(props.map((p) => p.id));
  const tenantIds = new Set(contracts.map((c) => c.tenant_id));
  const contractIds = new Set(contracts.map((c) => c.id));
  const inScope = (r: any) => (r.contract_id ? contractIds.has(r.contract_id) : r.tenant_id ? tenantIds.has(r.tenant_id) : r.property_id ? propIds.has(r.property_id) : !o.tenantId && !o.propertyId);
  const inScopeProp = (r: any) => (o.tenantId ? (r.tenant_id ? tenantIds.has(r.tenant_id) : r.contract_id ? contractIds.has(r.contract_id) : false) : r.property_id ? propIds.has(r.property_id) : !o.propertyId);
  const inPeriod = (iso?: string | null) => !!iso && iso.slice(0, 10) >= o.start && iso.slice(0, 10) <= o.end;

  const lotsAll = await all(admin.from('rental_lots').select('*').eq('user_id', ownerId).limit(lim));
  const lots = lotsAll.filter((l) => propIds.has(l.property_id));
  const payments = (await all(admin.from('payments').select('*').eq('user_id', ownerId).limit(lim))).filter(inScope);
  const expenses = (await all(admin.from('expenses').select('*').eq('user_id', ownerId).limit(lim))).filter((e) => (o.tenantId ? false : e.property_id ? propIds.has(e.property_id) : !o.propertyId));
  // Côté locataire : pas d'interventions d'un immeuble partagé (elles concernent d'autres occupants)
  const sharedProps = new Set(lotsAll.map((l) => l.property_id));
  const interventions = (await all(admin.from('interventions').select('*').eq('user_id', ownerId).limit(lim))).filter((i) => propIds.has(i.property_id) && !(audience === 'tenant' && sharedProps.has(i.property_id)));
  const inspections = (await all(admin.from('property_inspections').select('*').eq('user_id', ownerId).limit(lim))).filter((i) => (o.tenantId ? (i.contract_id && contractIds.has(i.contract_id)) : propIds.has(i.property_id)));
  const receipts = (await all(admin.from('receipts').select('id, number, period_month, amount, paid_at, tenant_id, property_id, contract_id, kind').eq('user_id', ownerId).limit(lim))).filter(inScope);
  const sigs = (await all(admin.from('lease_signatures').select('contract_id, signer_role, signed_at').eq('user_id', ownerId).limit(lim))).filter((s) => contractIds.has(s.contract_id));
  const docs = (await all(admin.from('documents').select('id, category, property_id, tenant_id, created_at').eq('user_id', ownerId).limit(lim))).filter((d) => (d.tenant_id ? tenantIds.has(d.tenant_id) : d.property_id ? propIds.has(d.property_id) : !o.tenantId && !o.propertyId));
  const comms = (await all(admin.from('tenant_communications').select('*').eq('user_id', ownerId).limit(lim))).filter((c) => tenantIds.has(c.tenant_id) && (audience === 'owner' || ['reminder', 'formal_notice', 'promise'].includes(String(c.kind))));

  const tById: Record<string, any> = Object.fromEntries(tenantsAll.map((t) => [t.id, t]));
  const pById: Record<string, any> = Object.fromEntries(props.map((p) => [p.id, p]));
  const lotById: Record<string, any> = Object.fromEntries(lots.map((l) => [l.id, l]));
  const label = (p: any) => (p ? `${p.title}${p.dh_code ? ` #${p.dh_code}` : ''}` : '—');

  // Mois de la période
  const sd = new Date(`${o.start}T00:00:00Z`), ed = new Date(`${o.end}T00:00:00Z`);
  const months: { key: string; label: string; first: string; last: string }[] = [];
  for (let d = new Date(Date.UTC(sd.getUTCFullYear(), sd.getUTCMonth(), 1)); d <= ed; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    months.push({ key: ymd(d).slice(0, 7), label: `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`, first: ymd(d), last: ymd(last) });
  }
  const today = new Date(Date.now() + 3600 * 1000); // heure du Bénin
  const todayIso = ymd(today);
  const isActiveIn = (c: any, m: { first: string; last: string }) => {
    if (String(c.start_date) > m.last) return false;
    const end = c.end_date ? String(c.end_date) : c.status === 'active' ? '9999-12-31' : null;
    return end !== null && end >= m.first;
  };
  // Un loyer de ce mois est « exigible » une fois le mois commencé (le mois en cours : après le jour de paiement)
  const due = (c: any, m: { key: string; first: string }) => m.first <= todayIso && (m.key < todayIso.slice(0, 7) || today.getUTCDate() > num(c.payment_day || 5));
  const rentPays = payments.filter((p) => PAID.includes(String(p.status)) && (!p.kind || p.kind === 'rent'));

  let expectedTotal = 0, collectedTotal = 0, unpaidTotal = 0, lateCount = 0;
  const unpaidContracts = new Set<string>();
  const monthly = months.map((m) => {
    let expected = 0;
    for (const c of contracts) {
      if (!isActiveIn(c, m) || m.first > todayIso) continue;
      expected += num(c.rent_amount);
      const paid = rentPays.filter((p) => p.contract_id === c.id && p.period_month === m.key).reduce((n, p) => n + num(p.amount), 0);
      if (due(c, m) && paid < num(c.rent_amount)) { unpaidTotal += num(c.rent_amount) - paid; lateCount++; unpaidContracts.add(c.id); }
    }
    const collected = rentPays.filter((p) => p.period_month === m.key).reduce((n, p) => n + num(p.amount), 0);
    const exp = expenses.filter((e) => monthKey(String(e.expense_date)) === m.key);
    const charges = exp.filter((e) => CHARGE_CATS.includes(String(e.category))).reduce((n, e) => n + num(e.amount), 0);
    let repairs = exp.filter((e) => !CHARGE_CATS.includes(String(e.category))).reduce((n, e) => n + num(e.amount), 0);
    // Interventions terminées avec coût, sauf si une dépense équivalente est déjà saisie (évite le doublon)
    if (!o.tenantId) for (const i of interventions) {
      const when = String(i.resolved_at || i.created_at).slice(0, 10);
      if (i.status === 'done' && num(i.cost) > 0 && monthKey(when) === m.key && !expenses.some((e) => e.property_id === i.property_id && num(e.amount) === num(i.cost) && Math.abs(+new Date(String(e.expense_date)) - +new Date(when)) < 32 * 86400000)) repairs += num(i.cost);
    }
    const commissions = contracts.filter((c) => c.commission_status === 'paid' && c.commission_paid_at && monthKey(String(c.commission_paid_at)) === m.key).reduce((n, c) => n + num(c.commission_amount), 0);
    expectedTotal += expected; collectedTotal += collected;
    return { key: m.key, label: m.label, expected, collected, charges, repairs, commissions, net: collected - charges - repairs - commissions };
  });
  const sum = (k: 'charges' | 'repairs' | 'commissions') => monthly.reduce((n, m) => n + m[k], 0);
  const charges = sum('charges'), repairs = sum('repairs'), commissions = sum('commissions');
  const recovery = expectedTotal > 0 ? Math.round((collectedTotal / expectedTotal) * 1000) / 10 : 0;

  // Occupation : emplacements (lots × nombre d'unités, ou bien entier) occupés / total, mois par mois écoulés
  const elapsed = months.filter((m) => m.first <= todayIso);
  let slots = 0, occ = 0;
  const unitsOf = (p: any) => { const ls = lots.filter((l) => l.property_id === p.id); return ls.length ? ls.map((l) => ({ lot: l, n: Math.max(1, num(l.unit_count)) })) : [{ lot: null as any, n: 1 }]; };
  for (const p of props) for (const u of unitsOf(p)) for (const m of elapsed) {
    slots += u.n;
    const n = contracts.filter((c) => c.property_id === p.id && (u.lot ? c.lot_id === u.lot.id : true) && isActiveIn(c, m)).length;
    occ += Math.min(u.n, n);
  }
  const occupancy = slots ? Math.round((occ / slots) * 1000) / 10 : 0;
  const occupiedMonths = elapsed.length ? Math.round((occ / Math.max(1, slots / elapsed.length)) ) : 0;

  // Détail par bien
  const perProperty = props.map((p) => {
    const cs = contracts.filter((c) => c.property_id === p.id && String(c.start_date) <= o.end && (!c.end_date || String(c.end_date) >= o.start));
    const current = cs.find((c) => c.status === 'active') || cs[cs.length - 1];
    const t = current ? tById[current.tenant_id] : null;
    const mv: string[] = [];
    for (const c of cs) {
      const tn = tById[c.tenant_id]?.full_name || 'Locataire';
      if (inPeriod(String(c.start_date))) mv.push(`Entrée de ${tn} le ${fr(String(c.start_date))}`);
      if (c.end_date && inPeriod(String(c.end_date))) mv.push(`Fin de bail de ${tn} le ${fr(String(c.end_date))}`);
    }
    for (const i of interventions.filter((x) => x.property_id === p.id && inPeriod(String(x.created_at)))) mv.push(`Intervention ${i.title} le ${fr(String(i.created_at))}, ${i.status === 'done' ? 'résolue' : i.status === 'cancelled' ? 'annulée' : 'en cours'}`);
    const insp = inspections.filter((x) => x.property_id === p.id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    const unpaid = cs.some((c) => unpaidContracts.has(c.id));
    const lotsOf = lots.filter((l) => l.property_id === p.id);
    return {
      id: p.id, title: p.title, dh_code: p.dh_code || null, location: [p.neighborhood, p.city, p.country].filter(Boolean).join(', '),
      description: [p.type, p.bedrooms ? `${p.bedrooms} chambre(s)` : null, p.area ? `${p.area} m²` : null].filter(Boolean).join(' · '),
      tenant: t?.full_name || null, lease: current ? `Bail du ${fr(String(current.start_date))}${current.end_date ? ` au ${fr(String(current.end_date))}` : ''}` : null,
      rent: current ? num(current.rent_amount) : lotsOf.length ? lotsOf.reduce((n, l) => n + num(l.rent_amount) * Math.max(1, num(l.unit_count)), 0) : num(p.price),
      lots: lotsOf.map((l) => ({ label: l.label, dh_code: l.dh_code || null, rent: num(l.rent_amount), units: Math.max(1, num(l.unit_count)) })),
      status: !cs.length ? 'Vacant' : unpaid ? 'Impayé partiel' : 'En cours', movements: mv,
      inspection: insp ? `État des lieux ${insp.kind === 'exit' ? 'de sortie' : "d'entrée"} du ${fr(String(insp.inspected_on))}, horodaté le ${new Date(insp.created_at).toLocaleString('fr-FR', { timeZone: 'Africa/Porto-Novo' })}` : null,
    };
  });

  // Chronologie générée depuis les fiches
  const timeline: { at: string; text: string }[] = [];
  for (const c of contracts) {
    const tn = tById[c.tenant_id]?.full_name || 'Locataire', pl = label(pById[c.property_id]);
    if (inPeriod(String(c.start_date))) timeline.push({ at: String(c.start_date), text: `Entrée de ${tn} — ${pl}` });
    if (c.end_date && inPeriod(String(c.end_date))) timeline.push({ at: String(c.end_date), text: `Fin de bail de ${tn} — ${pl}` });
  }
  for (const s of sigs.filter((x) => inPeriod(x.signed_at))) { const c = contracts.find((k) => k.id === s.contract_id); timeline.push({ at: s.signed_at, text: `Bail signé et horodaté (${s.signer_role === 'owner' ? 'bailleur' : 'locataire'}) — ${label(pById[c?.property_id])}` }); }
  for (const i of interventions.filter((x) => inPeriod(String(x.created_at)))) timeline.push({ at: String(i.created_at), text: `Intervention « ${i.title} » — ${label(pById[i.property_id])}${num(i.cost) ? `, coût ${num(i.cost).toLocaleString('fr-FR')} FCFA` : ''}, ${i.status === 'done' ? 'résolue' : i.status === 'cancelled' ? 'annulée' : 'en cours'}` });
  for (const x of inspections.filter((i) => inPeriod(String(i.inspected_on)))) timeline.push({ at: String(x.inspected_on), text: `État des lieux ${x.kind === 'exit' ? 'de sortie' : "d'entrée"} — ${label(pById[x.property_id])}` });
  for (const c of comms.filter((x) => inPeriod(x.created_at))) timeline.push({ at: c.created_at, text: `${c.kind === 'formal_notice' ? 'Mise en demeure' : c.kind === 'incident' ? 'Incident' : c.kind === 'promise' ? 'Promesse de paiement' : 'Relance'} — ${tById[c.tenant_id]?.full_name || ''} : ${String(c.content).slice(0, 140)}` });
  if (unpaidTotal > 0) timeline.push({ at: todayIso, text: `Impayés au ${fr(todayIso)} : ${unpaidTotal.toLocaleString('fr-FR')} FCFA sur ${lateCount} loyer(s)` });
  timeline.sort((a, b) => a.at.localeCompare(b.at));

  const tenantInfo = o.tenantId ? (() => {
    const t = tById[o.tenantId!];
    const first = contracts.slice().sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)))[0];
    return t && first ? {
      name: t.full_name, dh_code: t.dh_code || null, deposit: num(first.deposit_amount), deposit_returned: num(t.deposit_returned), deposit_retained: num(t.deposit_retained), deposit_note: t.deposit_note || null,
      exit_date: t.exit_date || null, exit_reason: t.exit_reason || null, move_in: String(first.start_date), total_paid: collectedTotal, balance: unpaidTotal,
      entry_inspection: inspections.find((i) => i.kind === 'entry')?.inspected_on || null, exit_inspection: inspections.find((i) => i.kind === 'exit')?.inspected_on || null,
      other_payments: payments.filter((p) => PAID.includes(String(p.status)) && p.kind && p.kind !== 'rent' && inPeriod(String(p.payment_date))).map((p) => ({ label: p.label || p.kind, period: p.period_month, amount: num(p.amount) })),
      receipts: receipts.filter((r) => inPeriod(String(r.paid_at))).map((r) => ({ number: r.number, period: r.period_month, amount: num(r.amount), kind: r.kind })),
    } : null;
  })() : null;

  return {
    audience, kind: o.kind,
    period: { start: o.start, end: o.end, partial: todayIso < o.end },
    owner: { name: owner?.full_name || '—' },
    scope: { property: o.propertyId ? label(pById[o.propertyId]) : null, tenant: o.tenantId ? tById[o.tenantId]?.full_name || null : null },
    patrimony: props.map((p) => ({ title: p.title, dh_code: p.dh_code || null, type: p.type || null, location: [p.neighborhood, p.city].filter(Boolean).join(', '), lots: lots.filter((l) => l.property_id === p.id).length })),
    kpis: { properties: props.length, occupancy, occupied_months: occupiedMonths, months: elapsed.length, expected: expectedTotal, collected: collectedTotal, unpaid: unpaidTotal, late_count: lateCount, recovery },
    finance: { collected: collectedTotal, charges, repairs, commissions, net: collectedTotal - charges - repairs - commissions, months: monthly },
    monthly_rent: perProperty.reduce((n, p) => n + p.rent, 0),
    properties: perProperty, timeline: timeline.slice(0, 300), tenant: tenantInfo,
    annexes: {
      leases: new Set(sigs.map((s) => s.contract_id)).size, inspections: inspections.filter((i) => inPeriod(String(i.inspected_on))).length,
      receipts: receipts.filter((r) => inPeriod(String(r.paid_at))).length, invoices: docs.filter((d) => d.category === 'facture' && inPeriod(d.created_at)).length,
      statements: payments.filter((p) => PAID.includes(String(p.status)) && inPeriod(String(p.payment_date))).length, documents: docs.length,
    },
  };
}

export async function createReport(admin: Admin, ownerId: string, o: ReportOpts, automatic = false) {
  const snap = await buildSnapshot(admin, ownerId, o);
  const year = Number(o.start.slice(0, 4));
  const fullYear = o.start === `${year}-01-01` && o.end === `${year}-12-31`;
  const title = o.kind === 'annual' && fullYear ? `Rapport Annuel de Gestion Locative ${year}`
    : o.kind === 'tenant_annual' ? `Rapport annuel de mon logement ${year}`
    : o.kind === 'property' ? `Rapport de Gestion, ${snap.scope.property}`
    : o.kind === 'lease_end' ? `Rapport de fin de bail, ${snap.scope.tenant || 'locataire'}`
    : o.kind === 'tenant' ? `Rapport de Gestion, locataire ${snap.scope.tenant}`
    : o.kind === 'tenant_period' ? `Rapport de mon logement du ${fr(o.start)} au ${fr(o.end)}`
    : `Rapport de Gestion du ${fr(o.start)} au ${fr(o.end)}`;
  const { data: num_, error: ne } = await admin.rpc('next_report_number', { p_year: year });
  if (ne || !num_) throw new Error(`Numérotation impossible (${ne?.message || 'migration 0028 appliquée ?'})`);
  const verify = randomBytes(9).toString('hex');
  const generatedAt = new Date().toISOString();
  const full = { ...snap, meta: { number: num_, title, generated_at: generatedAt, verify_code: verify } };
  const hash = createHash('sha256').update(JSON.stringify(full)).digest('hex');
  const { data, error } = await admin.from('reports').insert({
    number: num_, verify_code: verify, user_id: ownerId, tenant_account_id: o.tenantAccountId || null, tenant_id: o.tenantId || null, property_id: o.propertyId || null,
    kind: o.kind, title, period_start: o.start, period_end: o.end, automatic, snapshot: full, content_hash: hash, created_at: generatedAt,
  }).select('id, number').single();
  if (error) throw new Error(error.message);
  return data as { id: string; number: string };
}

/** Le 15 janvier (heure du Bénin) : génère le rapport annuel de l'année écoulée pour chaque propriétaire. */
export async function runAutoAnnualReports(): Promise<{ created: number; skipped: number; failed: number }> {
  const out = { created: 0, skipped: 0, failed: 0 };
  const admin = getAdmin(); if (!admin) return out;
  const now = new Date(Date.now() + 3600 * 1000);
  if (!(now.getUTCMonth() === 0 && now.getUTCDate() === 15)) return out;
  const year = now.getUTCFullYear() - 1;
  const { data } = await admin.from('properties').select('user_id').limit(20000);
  for (const ownerId of Array.from(new Set((data || []).map((r: any) => r.user_id)))) {
    try {
      const { data: exists } = await admin.from('reports').select('id').eq('user_id', ownerId).eq('kind', 'annual').eq('automatic', true).eq('period_start', `${year}-01-01`).limit(1);
      if (exists?.length) { out.skipped++; continue; }
      await createReport(admin, ownerId as string, { kind: 'annual', start: `${year}-01-01`, end: `${year}-12-31` }, true);
      out.created++;
      await pushToUser(ownerId as string, `Votre rapport annuel ${year} est prêt`, 'Consultez-le dans Documents > Rapports annuels.', '/dashboard/rapports').catch(() => null);
    } catch (e: any) { console.error('[rapport annuel]', e?.message); out.failed++; }
  }
  return out;
}

export function registerReportRoutes(app: express.Express, rateLimit: Rate) {
  app.post('/api/reports/generate', rateLimit('report', 20, 3600_000), async (req, res) => {
    try {
      const admin = getAdmin(); if (!admin) return res.status(503).json({ error: 'Service indisponible.' });
      const h = String(req.headers.authorization || '');
      const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
      const { data: au } = token ? await admin.auth.getUser(token) : { data: null as any };
      const user = au?.user; if (!user) return res.status(401).json({ error: 'Session invalide ou expirée.' });
      const b = req.body || {};
      const kind = String(b.kind || '');
      const start = String(b.start || ''), end = String(b.end || '');
      if (!DATE_RE.test(start) || !DATE_RE.test(end) || start > end) return res.status(400).json({ error: 'Période invalide.' });
      if (+new Date(end) - +new Date(start) > 3700 * 86400000) return res.status(400).json({ error: 'La période ne peut pas dépasser 10 ans.' });
      const { data: me } = await admin.from('profiles').select('role').eq('id', user.id).maybeSingle();

      if (me?.role === 'tenant') {
        if (!KINDS_TENANT.includes(kind)) return res.status(400).json({ error: 'Type de rapport non autorisé.' });
        const { data: t } = await admin.from('tenants').select('id, user_id').eq('account_id', user.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (!t) return res.status(404).json({ error: 'Aucun logement rattaché à votre compte.' });
        const r = await createReport(admin, t.user_id, { kind, start, end, tenantId: t.id, tenantAccountId: user.id });
        return res.json(r);
      }
      if (!KINDS_OWNER.includes(kind)) return res.status(400).json({ error: 'Type de rapport non autorisé.' });
      let propertyId: string | null = null, tenantId: string | null = null;
      if (b.property_id) { const { data } = await admin.from('properties').select('id').eq('id', String(b.property_id)).eq('user_id', user.id).maybeSingle(); if (!data) return res.status(404).json({ error: 'Bien introuvable.' }); propertyId = data.id; }
      if (b.tenant_id) { const { data } = await admin.from('tenants').select('id').eq('id', String(b.tenant_id)).eq('user_id', user.id).maybeSingle(); if (!data) return res.status(404).json({ error: 'Locataire introuvable.' }); tenantId = data.id; }
      if (kind === 'property' && !propertyId) return res.status(400).json({ error: 'Choisissez un bien.' });
      if ((kind === 'tenant' || kind === 'lease_end') && !tenantId) return res.status(400).json({ error: 'Choisissez un locataire.' });
      const r = await createReport(admin, user.id, { kind, start, end, propertyId, tenantId });
      return res.json(r);
    } catch (e: any) {
      console.error('[reports/generate]', e?.message);
      return res.status(500).json({ error: e?.message || 'Génération impossible.' });
    }
  });
}
