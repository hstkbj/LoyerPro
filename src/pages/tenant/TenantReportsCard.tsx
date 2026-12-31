import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileBadge } from 'lucide-react';
import { reportService, ReportRow } from '../../services/reports/reportService';
import { dialog } from '../../lib/dialog';

const fr = (iso: string) => iso.split('-').reverse().join('/');

/** Rapports du locataire : uniquement son logement. */
export function TenantReportsCard({ moveIn }: { moveIn?: string | null }) {
  const now = new Date();
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [start, setStart] = useState(`${now.getFullYear()}-01-01`);
  const [end, setEnd] = useState(now.toISOString().slice(0, 10));
  const [error, setError] = useState('');
  const load = () => reportService.list().then((r) => { setRows(r); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const run = async (body: Parameters<typeof reportService.generate>[0]) => {
    setBusy(true);
    try { const r = await reportService.generate(body); await load(); await dialog.alert(`Rapport ${r.number} généré et archivé.`); }
    catch (e: any) { await dialog.alert(e.message); } finally { setBusy(false); }
  };
  // Dernier anniversaire du bail (rapport annuel proposé à chaque année de bail révolue)
  let anniversary: { start: string; end: string } | null = null;
  if (moveIn) {
    const m = new Date(`${moveIn}T00:00:00Z`);
    let y = now.getUTCFullYear();
    let a = new Date(Date.UTC(y, m.getUTCMonth(), m.getUTCDate()));
    if (a > now) a = new Date(Date.UTC(y - 1, m.getUTCMonth(), m.getUTCDate()));
    if (a.getUTCFullYear() > m.getUTCFullYear()) {
      const s = new Date(Date.UTC(a.getUTCFullYear() - 1, a.getUTCMonth(), a.getUTCDate()));
      const e = new Date(a.getTime() - 86400000);
      anniversary = { start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10) };
    }
  }
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink"><FileBadge className="h-4 w-4 text-brand-600" /> Mes rapports</h2>
      {error && <p className="mb-2 text-xs text-rose-700">{error}</p>}
      {anniversary && <div className="mb-3 rounded-lg bg-rose-50 p-3 text-xs"><p className="font-semibold text-brand-700">Votre bail a fait un an : votre rapport annuel est disponible.</p>
        <button disabled={busy} onClick={() => run({ kind: 'tenant_annual', ...anniversary! })} className="mt-2 rounded-full bg-brand-600 px-3 py-1.5 font-semibold text-white disabled:opacity-60">Générer mon rapport annuel ({fr(anniversary.start)} – {fr(anniversary.end)})</button></div>}
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-10 rounded-md border border-slate-200 px-3 text-sm" aria-label="Du" />
        <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="h-10 rounded-md border border-slate-200 px-3 text-sm" aria-label="Au" />
        <button disabled={busy} onClick={() => run({ kind: 'tenant_period', start, end })} className="h-10 rounded-md bg-brand-600 px-4 text-sm font-semibold text-white disabled:opacity-60">Générer</button>
      </div>
      <button disabled={busy} onClick={() => run({ kind: 'lease_end', start: moveIn || start, end: now.toISOString().slice(0, 10) })} className="mt-2 text-xs font-semibold text-brand-700 underline">Générer mon rapport de fin de bail (de l'entrée à aujourd'hui)</button>
      {rows.length > 0 && <ul className="mt-3 divide-y divide-slate-100">{rows.map((r) => <li key={r.id}><Link to={`/locataire/rapports/${r.id}`} className="block py-2 text-sm hover:text-brand-700"><span className="font-semibold">{r.title}</span><br /><span className="text-xs text-slate-500">{r.number} · {fr(r.period_start)} – {fr(r.period_end)}</span></Link></li>)}</ul>}
    </section>
  );
}
