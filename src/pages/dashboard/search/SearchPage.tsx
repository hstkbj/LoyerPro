import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Search } from 'lucide-react';
import { dossierService } from '../../../services/dossier/dossierService';
import { PageHeader, Panel, dateFr } from '../operations/shared';
import { formatFCFA } from '../../../lib/utils';

type R = Awaited<ReturnType<typeof dossierService.search>>;
const EMPTY: R = { properties: [], tenants: [], documents: [], payments: [], events: [], communications: [] };

export function SearchPage() {
  const base = useLocation().pathname.startsWith('/gestion') ? '/gestion' : '/dashboard';
  const [q, setQ] = useState('');
  const [res, setRes] = useState<R>(EMPTY);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) { setRes(EMPTY); return; }
    setBusy(true);
    const h = setTimeout(() => { dossierService.search(q).then(setRes).catch(() => setRes(EMPTY)).finally(() => setBusy(false)); }, 350);
    return () => clearTimeout(h);
  }, [q]);
  const total = Object.values(res).reduce((n: number, a) => n + (a as unknown[]).length, 0);
  const row = 'flex items-center justify-between gap-3 py-2 text-sm hover:text-brand-700';
  return (
    <div className="space-y-5">
      <PageHeader title="Recherche" description="Un bien, un locataire, un code #DH, un document, un paiement, une relance ou un événement de l'historique." />
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex. DH-0001, Koffi, loyer mars, bail…" className="h-11 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-brand-500" />
      </div>
      {q.trim().length >= 2 && !busy && total === 0 && <p className="text-sm text-slate-500">Aucun résultat pour « {q} ».</p>}
      {res.properties.length > 0 && <Panel title="Biens et unités"><ul className="divide-y divide-slate-100">{res.properties.map((p: any) => <li key={p.id + (p.unit || '')}><Link className={row} to={`${base}/properties/${p.id}${p.unit ? `?unit=${p.unit}` : ''}`}><span className="font-semibold">{p.title}</span><span className="text-xs text-slate-500">#{p.dh_code} {p.city ? `· ${p.city}` : ''}</span></Link></li>)}</ul></Panel>}
      {res.tenants.length > 0 && <Panel title="Locataires"><ul className="divide-y divide-slate-100">{res.tenants.map((t: any) => <li key={t.id}><Link className={row} to={`${base}/tenants/${t.id}`}><span className="font-semibold">{t.full_name}</span><span className="text-xs text-slate-500">#{t.dh_code} · {t.phone}</span></Link></li>)}</ul></Panel>}
      {res.documents.length > 0 && <Panel title="Documents"><ul className="divide-y divide-slate-100">{res.documents.map((d: any) => <li key={d.id}><Link className={row} to={d.tenant_id ? `${base}/tenants/${d.tenant_id}` : `${base}/properties/${d.property_id}`}><span className="font-semibold">{d.name}</span><span className="text-xs text-slate-500">{dateFr(d.created_at)}</span></Link></li>)}</ul></Panel>}
      {res.payments.length > 0 && <Panel title="Paiements"><ul className="divide-y divide-slate-100">{res.payments.map((x: any) => <li key={x.id}><Link className={row} to={x.property_id ? `${base}/properties/${x.property_id}` : `${base}/payments`}><span className="font-semibold">{formatFCFA(x.amount)} · {x.period_month}</span><span className="text-xs text-slate-500">{x.reference || dateFr(x.payment_date)}</span></Link></li>)}</ul></Panel>}
      {res.communications.length > 0 && <Panel title="Relances et communications"><ul className="divide-y divide-slate-100">{res.communications.map((c: any) => <li key={c.id}><Link className={row} to={`${base}/tenants/${c.tenant_id}`}><span className="truncate">{c.content}</span><span className="shrink-0 text-xs text-slate-500">{dateFr(c.created_at)}</span></Link></li>)}</ul></Panel>}
      {res.events.length > 0 && <Panel title="Historique"><ul className="divide-y divide-slate-100">{res.events.map((e: any) => <li key={e.id}><Link className={row} to={e.tenant_id ? `${base}/tenants/${e.tenant_id}` : e.property_id ? `${base}/properties/${e.property_id}` : `${base}`}><span className="truncate">{e.summary}</span><span className="shrink-0 text-xs text-slate-500">{dateFr(e.created_at)}</span></Link></li>)}</ul></Panel>}
    </div>
  );
}
