import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileBadge, Sparkles } from 'lucide-react';
import { reportService, ReportRow } from '../../../services/reports/reportService';
import { getSupabase } from '../../../services/supabase/client';
import { PageHeader, Panel } from '../operations/shared';
import { dialog } from '../../../lib/dialog';

const KIND: Record<string, string> = { annual: 'Annuel', period: 'Période', property: 'Bien', tenant: 'Locataire', lease_end: 'Fin de bail', tenant_annual: 'Annuel logement', tenant_period: 'Période logement' };
const stamp = (iso: string) => `${new Date(iso).toLocaleDateString('fr-FR')} à ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
const fr = (iso: string) => iso.split('-').reverse().join('/');
const input = 'h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-500';

/** Documents > Rapports annuels : rapports figés, numérotés, vérifiables. */
export function AnnualReportsPage() {
  const now = new Date();
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [props, setProps] = useState<any[]>([]);
  const [tenants, setTenants] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState('period');
  const [start, setStart] = useState(`${now.getFullYear()}-01-01`);
  const [end, setEnd] = useState(now.toISOString().slice(0, 10));
  const [propertyId, setPropertyId] = useState('');
  const [tenantId, setTenantId] = useState('');

  const load = () => reportService.list().then((r) => { setRows(r); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    const sb = getSupabase();
    sb?.from('properties').select('id, title, dh_code').order('title').then(({ data }) => setProps(data || []));
    sb?.from('tenants').select('id, full_name, dh_code').order('full_name').then(({ data }) => setTenants(data || []));
  }, []);

  const run = async (body: Parameters<typeof reportService.generate>[0]) => {
    setBusy(true);
    try { const r = await reportService.generate(body); await load(); await dialog.alert(`Rapport ${r.number} généré et archivé.`); }
    catch (e: any) { await dialog.alert(e.message); }
    finally { setBusy(false); }
  };
  const annual = (y: number) => run({ kind: 'annual', start: `${y}-01-01`, end: `${y}-12-31` });
  const custom = (e: React.FormEvent) => {
    e.preventDefault();
    if (kind === 'property' && !propertyId) return dialog.alert('Choisissez un bien.');
    if ((kind === 'tenant' || kind === 'lease_end') && !tenantId) return dialog.alert('Choisissez un locataire.');
    return run({ kind, start, end, property_id: kind === 'property' ? propertyId : undefined, tenant_id: kind === 'tenant' || kind === 'lease_end' ? tenantId : undefined });
  };
  const years: string[] = Array.from(new Set<string>(rows.map((r) => r.period_start.slice(0, 4)))).sort().reverse();

  return (
    <div className="space-y-5">
      <PageHeader title="Rapports annuels" description="Chaque rapport est horodaté, numéroté, non modifiable, archivé à vie et vérifiable par QR code. Les chiffres viennent uniquement de vos fiches." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      <div className="rounded-2xl bg-gradient-to-br from-brand-600 to-rose-400 p-5 text-white">
        <p className="flex items-center gap-2 font-bold"><Sparkles className="h-4 w-4" /> Votre gestion en toute transparence</p>
        <p className="mt-1 text-xs opacity-95">Le rapport de l'année écoulée est généré automatiquement le 15 janvier. Vous pouvez aussi le générer à tout moment.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button disabled={busy} onClick={() => annual(now.getFullYear() - 1)} className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-brand-700 disabled:opacity-60">Rapport annuel {now.getFullYear() - 1}</button>
          <button disabled={busy} onClick={() => annual(now.getFullYear())} className="rounded-full bg-white/20 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">Année {now.getFullYear()} en cours (partiel)</button>
        </div>
      </div>
      <Panel title="Rapport sur mesure">
        <form onSubmit={custom} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Type
            <select value={kind} onChange={(e) => setKind(e.target.value)} className={`${input} mt-1 normal-case`}>
              <option value="period">Tout mon patrimoine</option><option value="property">Un logement</option><option value="tenant">Un locataire</option><option value="lease_end">Fin de bail d'un locataire</option>
            </select></label>
          <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Du<input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={`${input} mt-1`} /></label>
          <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Au<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={`${input} mt-1`} /></label>
          {kind === 'property' && <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Logement
            <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className={`${input} mt-1 normal-case`}><option value="">— choisir —</option>{props.map((p) => <option key={p.id} value={p.id}>{p.title} {p.dh_code ? `#${p.dh_code}` : ''}</option>)}</select></label>}
          {(kind === 'tenant' || kind === 'lease_end') && <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Locataire
            <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className={`${input} mt-1 normal-case`}><option value="">— choisir —</option>{tenants.map((t) => <option key={t.id} value={t.id}>{t.full_name} {t.dh_code ? `#${t.dh_code}` : ''}</option>)}</select></label>}
          <div className="flex items-end"><button disabled={busy} className="h-10 w-full rounded-md bg-brand-600 px-4 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Génération…' : 'Générer mon rapport'}</button></div>
        </form>
      </Panel>
      {rows.length === 0 ? <p className="text-sm text-slate-500">Aucun rapport pour le moment.</p> : years.map((y) => (
        <React.Fragment key={y}><Panel title={`Rapports ${y}`}>
          <ul className="divide-y divide-slate-100">{rows.filter((r) => r.period_start.startsWith(y)).map((r) => (
            <li key={r.id}><Link to={`/dashboard/rapports/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 py-3 hover:text-brand-700">
              <div className="flex items-center gap-3"><FileBadge className="h-5 w-5 shrink-0 text-brand-600" /><div><p className="text-sm font-semibold">{r.title}</p><p className="text-xs text-slate-500">{r.number} · du {fr(r.period_start)} au {fr(r.period_end)} · généré le {stamp(r.created_at)}{r.automatic ? ' · automatique' : ''}</p></div></div>
              <span className="rounded-full bg-rose-50 px-2.5 py-1 text-[10px] font-semibold text-brand-700">{KIND[r.kind] || r.kind}</span></Link></li>))}</ul>
        </Panel></React.Fragment>))}
    </div>
  );
}
