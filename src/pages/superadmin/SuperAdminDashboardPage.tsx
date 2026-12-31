import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Banknote, Building, Coins, Eye, HandCoins, Users, Wallet } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { formatFCFA } from '../../lib/utils';
import { isPaidStatus } from '../../lib/paymentStatus';

const TABS = ['Vue d’ensemble', 'Qui gagne combien', 'À surveiller', 'Journal'] as const;
type Tab = typeof TABS[number];
type Period = 'month' | '30d' | 'year' | 'all';
const PERIODS: Record<Period, string> = { month: 'Ce mois-ci', '30d': '30 derniers jours', year: 'Cette année', all: 'Depuis le début' };
const ROLE: Record<string, string> = { owner: 'Propriétaire', agency: 'Agence', gestionnaire: 'Gestionnaire', agent: 'Agent', superadmin: 'Super admin', tenant: 'Locataire' };
const ENTITY: Record<string, string> = { properties: 'Bien', tenants: 'Locataire', payments: 'Paiement', contracts: 'Contrat', interventions: 'Intervention', expenses: 'Dépense', documents: 'Document', tenant_communications: 'Relance', property_inspections: 'État des lieux', receipts: 'Quittance', lease_signatures: 'Signature' };
const METHOD: Record<string, string> = { momo: 'Mobile Money', flooz: 'Flooz', virement: 'Virement', especes: 'Espèces', cheque: 'Chèque' };
const stamp = (iso?: string | null) => (iso ? `${new Date(iso).toLocaleDateString('fr-FR')} ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '—');
const days = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
const sum = (a: any[], f: (x: any) => number) => a.reduce((n, x) => n + (Number(f(x)) || 0), 0);

const card = 'rounded-2xl border border-slate-100 bg-white p-5 shadow-[0_1px_8px_rgba(15,23,42,0.05)]';
const th = 'px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500';

function Tile({ icon: Icon, label, value, hint, tone }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; hint?: string; tone: string }) {
  return (
    <div className={card}>
      <div className={`mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}><Icon className="h-4.5 w-4.5" /></div>
      <p className="text-xl font-extrabold tracking-tight text-slate-900">{value}</p>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      {hint && <p className="mt-1 text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}

export function SuperAdminDashboardPage() {
  const [tab, setTab] = useState<Tab>('Vue d’ensemble');
  const [period, setPeriod] = useState<Period>('month');
  const [d, setD] = useState<any>(null);
  const [error, setError] = useState('');
  const [actor, setActor] = useState('all');
  const [kind, setKind] = useState('all');

  useEffect(() => {
    (async () => {
      const sb = getSupabase();
      if (!sb) { setError('Base de données non configurée.'); return; }
      const q = (t: string, cols: string, order = 'created_at', limit = 5000) => sb.from(t).select(cols).order(order, { ascending: false }).limit(limit);
      const [profiles, properties, payments, contracts, comms, payouts, rewards, subs, log, imps] = await Promise.all([
        q('profiles', 'id, full_name, role, created_at'), q('properties', 'id, title, user_id, management_mode, created_at'),
        q('payments', 'id, user_id, property_id, amount, status, payment_method, period_month, kind, created_at'),
        q('contracts', 'id, user_id, property_id, commission_amount, commission_status, status, created_at'),
        q('agent_commissions', '*'), q('agent_payout_requests', '*'), q('referral_rewards', '*'),
        q('subscriptions', 'id, user_id, amount, status, created_at'), q('activity_log', '*', 'created_at', 1500), q('admin_impersonations', '*', 'started_at', 100),
      ]);
      const failed = [profiles, properties, payments, contracts].find((r) => r.error);
      if (failed?.error) setError(failed.error.message);
      setD({
        profiles: profiles.data || [], properties: properties.data || [], payments: payments.data || [], contracts: contracts.data || [],
        comms: comms.data || [], payouts: payouts.data || [], rewards: rewards.data || [], subs: subs.data || [], log: log.data || [], imps: imps.data || [],
        logOk: !log.error,
      });
    })();
  }, []);

  const v = useMemo(() => {
    if (!d) return null;
    const now = new Date();
    const from = period === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1).getTime() : period === '30d' ? Date.now() - 30 * 86400000 : period === 'year' ? new Date(now.getFullYear(), 0, 1).getTime() : 0;
    const inP = (x: any) => new Date(x.created_at).getTime() >= from;
    const name: Record<string, string> = {}; const role: Record<string, string> = {};
    for (const p of d.profiles) { name[p.id] = p.full_name; role[p.id] = p.role; }
    const managedIds = new Set(d.properties.filter((p: any) => p.management_mode === 'managed').map((p: any) => p.id));
    const pays = d.payments.filter((x: any) => isPaidStatus(x.status) && inP(x));
    const rentPays = pays.filter((x: any) => !x.kind || x.kind === 'rent');
    const managedPays = rentPays.filter((x: any) => managedIds.has(x.property_id));
    const comm = d.contracts.filter((c: any) => Number(c.commission_amount) > 0);
    const commPaid = sum(comm.filter((c: any) => c.commission_status === 'paid'), (c) => c.commission_amount);
    const commDue = sum(comm.filter((c: any) => c.commission_status !== 'paid'), (c) => c.commission_amount);
    const subsIn = d.subs.filter((s: any) => inP(s) && s.status === 'active');
    // Bénéficiaires
    const who: Record<string, any> = {};
    const row = (id: string) => (who[id] ||= { id, earned: 0, paid: 0, toValidate: 0, payoutAsked: 0, label: '' });
    for (const c of d.comms) { const r = row(c.agent_id); r.label = 'Commissions agent'; if (c.status === 'validated') r.earned += Number(c.amount); if (c.status === 'pending') r.toValidate += Number(c.amount); }
    for (const p of d.payouts) { const r = row(p.agent_id); r.label = 'Commissions agent'; if (p.status === 'paid') r.paid += Number(p.amount); if (p.status === 'pending') r.payoutAsked += Number(p.amount); }
    for (const rw of d.rewards) { const r = row(rw.referrer_id); r.label = r.label ? r.label : 'Parrainage'; r.earned += Number(rw.amount); if (rw.status === 'paid') r.paid += Number(rw.amount); }
    const earners = Object.values(who).map((r: any) => ({ ...r, left: r.earned - r.paid })).sort((a: any, b: any) => b.earned - a.earned);
    // Journal / gestionnaires
    const log = d.log as any[];
    const staff = d.profiles.filter((p: any) => p.role === 'gestionnaire');
    const byStaff = staff.map((s: any) => {
      const mine = log.filter((e) => e.actor_id === s.id && inP(e));
      const pay = mine.filter((e) => e.entity_type === 'payments' && e.action === 'created');
      const cash = pay.filter((e) => e.new_values?.payment_method === 'especes');
      return { id: s.id, name: s.full_name, actions: mine.length, payCount: pay.length, payTotal: sum(pay, (e) => e.new_values?.amount), cashTotal: sum(cash, (e) => e.new_values?.amount),
        edits: mine.filter((e) => e.action !== 'created').length, last: mine[0]?.created_at };
    });
    // Alertes
    const alerts: { level: 'high' | 'mid'; text: string; at: string }[] = [];
    for (const e of log) {
      if (e.entity_type === 'payments') {
        const by = e.actor_name || 'Système';
        const amt = e.new_values?.amount ?? e.old_values?.amount;
        if (e.action === 'deleted') alerts.push({ level: 'high', at: e.created_at, text: `Paiement de ${formatFCFA(Number(amt || 0))} SUPPRIMÉ par ${by} (propriétaire : ${name[e.owner_id] || '—'})` });
        else if (e.action === 'updated' && (e.old_values?.amount !== undefined || e.old_values?.status !== undefined)) alerts.push({ level: 'high', at: e.created_at, text: `Paiement modifié par ${by} : ${Object.keys(e.new_values || {}).map((k) => `${k} ${String(e.old_values?.[k] ?? '—')} → ${String(e.new_values?.[k] ?? '—')}`).join(', ')}` });
        else if (e.action === 'created' && e.new_values?.payment_method === 'especes' && e.actor_id && e.actor_id !== e.owner_id) alerts.push({ level: 'mid', at: e.created_at, text: `Paiement en espèces de ${formatFCFA(Number(amt || 0))} saisi par ${by} pour ${name[e.owner_id] || '—'}` });
      }
      if (e.entity_type === 'contracts' && e.action === 'updated' && e.new_values?.commission_status) alerts.push({ level: 'mid', at: e.created_at, text: `Commission de contrat passée à « ${e.new_values.commission_status} » par ${e.actor_name || 'Système'}` });
      if (e.action === 'deleted' && e.entity_type !== 'payments' && ['contracts', 'receipts', 'expenses'].includes(e.entity_type)) alerts.push({ level: 'mid', at: e.created_at, text: `${ENTITY[e.entity_type]} supprimé(e) par ${e.actor_name || 'Système'}` });
    }
    for (const p of d.payouts.filter((x: any) => x.status === 'pending' && days(x.created_at) >= 3)) alerts.push({ level: 'mid', at: p.created_at, text: `Retrait de ${formatFCFA(Number(p.amount))} demandé par ${name[p.agent_id] || 'un agent'} depuis ${days(p.created_at)} jours` });
    for (const c of d.comms.filter((x: any) => x.status === 'pending' && days(x.created_at) >= 5)) alerts.push({ level: 'mid', at: c.created_at, text: `Commission de ${formatFCFA(Number(c.amount))} déclarée par ${name[c.agent_id] || 'un agent'} en attente de validation depuis ${days(c.created_at)} jours` });
    alerts.sort((a, b) => +new Date(b.at) - +new Date(a.at));
    // Revenus 6 mois
    const months: { k: string; l: string; v: number }[] = [];
    for (let i = 5; i >= 0; i--) { const dt = new Date(now.getFullYear(), now.getMonth() - i, 1); const k = dt.toISOString().slice(0, 7); months.push({ k, l: dt.toLocaleDateString('fr-FR', { month: 'short' }), v: 0 }); }
    for (const x of d.payments) if (isPaidStatus(x.status) && (!x.kind || x.kind === 'rent')) { const m = months.find((mm) => mm.k === String(x.period_month)); if (m) m.v += Number(x.amount); }
    // Top propriétaires
    const byOwner: Record<string, number> = {};
    for (const x of rentPays) byOwner[x.user_id] = (byOwner[x.user_id] || 0) + Number(x.amount);
    const top = Object.entries(byOwner).sort((a, b) => b[1] - a[1]).slice(0, 5);
    return {
      name, role, rentTotal: sum(rentPays, (x) => x.amount), managedTotal: sum(managedPays, (x) => x.amount), commPaid, commDue, subsTotal: sum(subsIn, (s) => s.amount),
      agentToValidate: sum(d.comms.filter((c: any) => c.status === 'pending'), (c) => c.amount), payoutsPending: sum(d.payouts.filter((p: any) => p.status === 'pending'), (p) => p.amount),
      rewardsDue: sum(d.rewards.filter((r: any) => r.status === 'due'), (r) => r.amount), newUsers: d.profiles.filter(inP).length, newProps: d.properties.filter(inP).length,
      earners, byStaff, alerts, months, top, managedCount: managedIds.size,
    };
  }, [d, period]);

  const events = useMemo(() => {
    if (!d) return [];
    return (d.log as any[]).filter((e) => (actor === 'all' || e.actor_id === actor) && (kind === 'all' || e.entity_type === kind)).slice(0, 200);
  }, [d, actor, kind]);

  if (!d || !v) return <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />;
  const maxM = Math.max(1, ...v.months.map((m) => m.v));
  const actors = Array.from(new Map((d.log as any[]).filter((e) => e.actor_id).map((e) => [e.actor_id, e.actor_name || v.name[e.actor_id] || '—'])).entries());
  const tabCls = (t: Tab) => `shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${tab === t ? 'bg-brand-600 text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Vue globale</h1>
          <p className="mt-0.5 text-xs text-slate-500">Tout ce qui se passe sur Daheemo et ce que chacun gagne, en un coup d’œil.</p>
        </div>
        <select value={period} onChange={(e) => setPeriod(e.target.value as Period)} className="h-10 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700">
          {Object.entries(PERIODS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={tabCls(t)}>{t}{t === 'À surveiller' && v.alerts.length ? ` (${v.alerts.length})` : ''}</button>)}
      </div>

      {tab === 'Vue d’ensemble' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile icon={Banknote} tone="bg-emerald-50 text-emerald-600" label="Loyers encaissés" value={formatFCFA(v.rentTotal)} hint={`dont ${formatFCFA(v.managedTotal)} sur biens confiés`} />
            <Tile icon={Coins} tone="bg-brand-50 text-brand-600" label="Commissions Daheemo encaissées" value={formatFCFA(v.commPaid)} hint={`${formatFCFA(v.commDue)} restent à encaisser`} />
            <Tile icon={Wallet} tone="bg-sky-50 text-sky-600" label="Abonnements" value={formatFCFA(v.subsTotal)} />
            <Tile icon={HandCoins} tone="bg-amber-50 text-amber-600" label="À verser aux agents et parrains" value={formatFCFA(v.earners.reduce((n: number, e: any) => n + e.left, 0))} hint={`${formatFCFA(v.payoutsPending)} de retraits demandés`} />
            <Tile icon={Users} tone="bg-violet-50 text-violet-600" label="Nouveaux inscrits" value={String(v.newUsers)} hint={`${d.profiles.length} comptes au total`} />
            <Tile icon={Building} tone="bg-slate-100 text-slate-600" label="Nouveaux biens" value={String(v.newProps)} hint={`${d.properties.length} au total · ${v.managedCount} confiés`} />
            <Tile icon={Eye} tone="bg-teal-50 text-teal-600" label="Commissions à valider" value={formatFCFA(v.agentToValidate)} />
            <Tile icon={AlertTriangle} tone={v.alerts.length ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'} label="Points à surveiller" value={String(v.alerts.length)} hint={v.alerts.length ? 'Voir l’onglet « À surveiller »' : 'Rien d’anormal'} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className={card}>
              <h2 className="mb-3 text-sm font-bold text-slate-900">Loyers encaissés · 6 derniers mois</h2>
              <div className="flex h-36 items-end gap-2">{v.months.map((m) => (
                <div key={m.k} className="flex flex-1 flex-col items-center gap-1" title={formatFCFA(m.v)}>
                  <div className="w-full rounded-t-lg bg-brand-400/80" style={{ height: `${Math.max(3, (m.v / maxM) * 100)}%` }} /><span className="text-[10px] text-slate-500">{m.l}</span>
                </div>))}</div>
            </div>
            <div className={card}>
              <h2 className="mb-3 text-sm font-bold text-slate-900">Propriétaires qui encaissent le plus</h2>
              {v.top.length === 0 ? <p className="text-sm text-slate-500">Aucun loyer sur la période.</p> : (
                <ul className="divide-y divide-slate-100 text-sm">{v.top.map(([id, amt]) => <li key={id} className="flex justify-between py-2"><span>{v.name[id] || '—'}</span><span className="font-semibold">{formatFCFA(amt)}</span></li>)}</ul>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {[['/superadmin/properties', 'Tous les biens'], ['/superadmin/users', 'Propriétaires'], ['/superadmin/commissions', 'Commissions & gestion'], ['/superadmin/agents', 'Agents'], ['/superadmin/payments', 'Transactions FedaPay']].map(([to, l]) => (
              <Link key={to} to={to} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-600 hover:bg-slate-50">{l}</Link>))}
          </div>
        </div>
      )}

      {tab === 'Qui gagne combien' && (
        <div className="space-y-6">
          <div className={card}>
            <h2 className="mb-1 text-sm font-bold text-slate-900">Agents et parrains</h2>
            <p className="mb-3 text-xs text-slate-500">Commissions validées et gains de parrainage, ce qui a déjà été versé et ce qu’il reste à payer.</p>
            {v.earners.length === 0 ? <p className="text-sm text-slate-500">Aucun gain enregistré pour le moment.</p> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-sm">
                <thead><tr><th className={th}>Personne</th><th className={th}>Type</th><th className={th}>Gagné</th><th className={th}>Déjà versé</th><th className={th}>Reste à verser</th><th className={th}>À valider</th><th className={th}>Retrait demandé</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{v.earners.map((e: any) => (
                  <tr key={e.id}><td className="px-3 py-2 font-semibold">{v.name[e.id] || '—'}</td><td className="px-3 py-2 text-slate-500">{e.label}</td><td className="px-3 py-2">{formatFCFA(e.earned)}</td><td className="px-3 py-2">{formatFCFA(e.paid)}</td><td className="px-3 py-2 font-semibold text-amber-700">{formatFCFA(e.left)}</td><td className="px-3 py-2">{formatFCFA(e.toValidate)}</td><td className="px-3 py-2">{formatFCFA(e.payoutAsked)}</td></tr>))}</tbody>
              </table></div>
            )}
          </div>
          <div className={card}>
            <h2 className="mb-1 text-sm font-bold text-slate-900">Gestionnaires · ce qu’ils ont saisi ({PERIODS[period].toLowerCase()})</h2>
            <p className="mb-3 text-xs text-slate-500">D’après l’historique : paiements enregistrés (dont espèces), modifications, dernière activité. Comparez avec ce qui arrive réellement sur vos comptes.</p>
            {v.byStaff.length === 0 ? <p className="text-sm text-slate-500">Aucun gestionnaire.</p> : (
              <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-sm">
                <thead><tr><th className={th}>Gestionnaire</th><th className={th}>Actions</th><th className={th}>Paiements saisis</th><th className={th}>Montant saisi</th><th className={th}>dont espèces</th><th className={th}>Modifications</th><th className={th}>Dernière action</th></tr></thead>
                <tbody className="divide-y divide-slate-100">{v.byStaff.map((s: any) => (
                  <tr key={s.id}><td className="px-3 py-2 font-semibold">{s.name}</td><td className="px-3 py-2">{s.actions}</td><td className="px-3 py-2">{s.payCount}</td><td className="px-3 py-2">{formatFCFA(s.payTotal)}</td><td className={`px-3 py-2 ${s.cashTotal ? 'font-semibold text-amber-700' : ''}`}>{formatFCFA(s.cashTotal)}</td><td className="px-3 py-2">{s.edits}</td><td className="px-3 py-2 text-xs text-slate-500">{stamp(s.last)}</td></tr>))}</tbody>
              </table></div>
            )}
          </div>
          <p className="text-[11px] text-slate-400">Les commissions de parrainage et d’agents viennent des tables de commissions ; les montants saisis par les gestionnaires viennent du journal d’historique, qui n’existe que depuis la migration 0025.</p>
        </div>
      )}

      {tab === 'À surveiller' && (
        <div className={card}>
          <h2 className="mb-3 text-sm font-bold text-slate-900">Ce qui mérite un coup d’œil</h2>
          {!d.logOk && <p className="mb-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Le journal d’historique n’est pas disponible : appliquez la migration 0025.</p>}
          {v.alerts.length === 0 ? <p className="text-sm text-emerald-700">Rien d’anormal détecté.</p> : (
            <ul className="space-y-2">{v.alerts.slice(0, 100).map((a, i) => (
              <li key={i} className={`flex gap-3 rounded-xl border p-3 text-sm ${a.level === 'high' ? 'border-rose-200 bg-rose-50/60' : 'border-amber-200 bg-amber-50/60'}`}>
                <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${a.level === 'high' ? 'text-rose-600' : 'text-amber-600'}`} />
                <div><p className="text-slate-800">{a.text}</p><p className="text-[11px] text-slate-500">{stamp(a.at)}</p></div>
              </li>))}</ul>
          )}
          <h3 className="mb-2 mt-6 text-sm font-bold text-slate-900">Entrées dans les comptes (super admin)</h3>
          {(d.imps as any[]).length === 0 ? <p className="text-xs text-slate-500">Aucune entrée enregistrée.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">{(d.imps as any[]).slice(0, 30).map((x) => (
              <li key={x.id} className="py-2"><span className="font-semibold">{x.target_name || '—'}</span> <span className="text-xs text-slate-500">({ROLE[x.target_role] || x.target_role})</span>
                <p className="text-xs text-slate-500">Entré le {stamp(x.started_at)} · {x.ended_at ? `sorti le ${stamp(x.ended_at)}` : 'sortie non enregistrée'}</p></li>))}</ul>)}
          <p className="mt-4 text-[11px] text-slate-400">Signalés : paiements supprimés ou modifiés, paiements en espèces saisis par un tiers, commissions changées de statut, retraits et commissions en attente depuis plusieurs jours.</p>
        </div>
      )}

      {tab === 'Journal' && (
        <div className={card}>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row">
            <select value={actor} onChange={(e) => setActor(e.target.value)} className="h-10 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold">
              <option value="all">Tous les auteurs</option>{actors.map(([id, n]) => <option key={id as string} value={id as string}>{n as string} ({ROLE[v.role[id as string]] || '—'})</option>)}
            </select>
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-10 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold">
              <option value="all">Tous les types</option>{Object.entries(ENTITY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          {events.length === 0 ? <p className="text-sm text-slate-500">Aucun événement.</p> : (
            <ul className="divide-y divide-slate-100">{events.map((e) => (
              <li key={e.id} className="py-2.5 text-sm">
                <p className="font-semibold text-slate-900">{e.summary} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">{ENTITY[e.entity_type] || e.entity_type}</span>
                  {e.new_values?.amount !== undefined && <span className="ml-2 text-xs font-semibold text-emerald-700">{formatFCFA(Number(e.new_values.amount))}{e.new_values.payment_method ? ` · ${METHOD[e.new_values.payment_method] || e.new_values.payment_method}` : ''}</span>}</p>
                <p className="text-xs text-slate-500">{stamp(e.created_at)} · par {e.actor_name || 'Système'} · compte de {v.name[e.owner_id] || '—'} · réf. {e.reference}</p>
              </li>))}</ul>
          )}
        </div>
      )}
    </div>
  );
}
