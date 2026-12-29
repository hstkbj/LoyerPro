import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import type { Tenant } from '../../../types';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { RecordPaymentModal } from '../../../components/dashboard/RecordPaymentModal';
import { pilothService, tenantSpaceUrl, type TenantContractRow } from '../../../services/piloth/pilothService';
import { dossierService, tenantStatus, type ContractLite } from '../../../services/dossier/dossierService';
import { formatFCFA } from '../../../lib/utils';
import { Wallet, Link2, Users, Plus, Search, Edit2, FolderOpen, MessageCircle, Download, RotateCcw } from 'lucide-react';
import { dialog } from '../../../lib/dialog';

const dateFr = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—');
type Quick = 'all' | 'ok' | 'late' | 'soon';

export function TenantsListPage() {
  const navigate = useNavigate();
  const base = useLocation().pathname.startsWith('/gestion') ? '/gestion' : '/dashboard';
  const [payFor, setPayFor] = useState<Tenant | null>(null);
  const [copied, setCopied] = useState('');
  const [loading, setLoading] = useState(true);
  const [d, setD] = useState<Awaited<ReturnType<typeof dossierService.loadTenantsOverview>> | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [search, setSearch] = useState('');
  const [propFilter, setPropFilter] = useState('');
  const [quick, setQuick] = useState<Quick>('all');
  const [showArchived, setShowArchived] = useState(false);

  const load = async () => {
    setLoading(true);
    try { setD(await dossierService.loadTenantsOverview()); setUpdatedAt(new Date()); }
    catch (err) { console.error('Error fetching tenants:', err); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const rows = useMemo(() => {
    if (!d) return [];
    return d.tenants.map((t: any) => {
      const contract: ContractLite | undefined = d.contracts.find((c) => c.tenant_id === t.id && c.status === 'active') || undefined;
      const last = d.contracts.find((c) => c.tenant_id === t.id);
      const c = contract || last;
      const st = tenantStatus(t, contract, contract ? d.paid[contract.id] || 0 : 0);
      return { t, contract, c, st, prop: c ? d.properties[c.property_id] : null, lot: c?.lot_id ? d.lots[c.lot_id] : null };
    });
  }, [d]);

  const active = rows.filter((r) => r.st.state !== 'left');
  const counts = {
    total: active.length,
    late: active.filter((r) => r.st.state === 'late').length,
    ok: active.filter((r) => r.st.state === 'ok' || r.st.state === 'notice').length,
    soon: active.filter((r) => r.st.endSoon).length,
  };

  const filtered = rows.filter((r) => {
    if (!showArchived && r.st.state === 'left') return false;
    if (showArchived && r.st.state !== 'left') return false;
    if (propFilter && r.c?.property_id !== propFilter) return false;
    if (quick === 'ok' && !(r.st.state === 'ok' || r.st.state === 'notice')) return false;
    if (quick === 'late' && r.st.state !== 'late') return false;
    if (quick === 'soon' && !r.st.endSoon) return false;
    const s = search.toLowerCase().replace('#', '');
    return !s || r.t.full_name.toLowerCase().includes(s) || (r.t.phone || '').toLowerCase().includes(s) || String(r.t.dh_code || '').toLowerCase().includes(s) || (r.prop?.title || '').toLowerCase().includes(s);
  });

  const copyLink = async (tenant: Tenant) => {
    if (!tenant.access_token) return;
    const url = tenantSpaceUrl(tenant.access_token);
    try { await navigator.clipboard.writeText(url); setCopied(tenant.id); setTimeout(() => setCopied(''), 2000); }
    catch { await dialog.prompt('Copiez le lien personnel du locataire :', { title: 'Lien du locataire', defaultValue: url, copyable: true, confirmLabel: 'Fermer' }); }
  };

  const remind = async (r: any) => {
    const msg = `Bonjour ${r.t.full_name}, nous vous rappelons que le loyer de ${r.contract ? formatFCFA(r.contract.rent_amount) : ''} pour ${r.prop?.title || 'votre logement'} est attendu. Merci de régulariser.`;
    window.open(`https://wa.me/${String(r.t.phone).replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    try { await dossierService.addCommunication({ tenant_id: r.t.id, property_id: r.c?.property_id, kind: 'reminder', channel: 'whatsapp', content: msg }); } catch { /* journalisation facultative */ }
  };

  const exportCsv = () => {
    const head = ['Code', 'Locataire', 'Téléphone', 'Bien', 'Unité', 'Début', 'Échéance', 'Loyer', 'Statut'];
    const lines = filtered.map((r) => [r.t.dh_code, r.t.full_name, r.t.phone, r.prop?.title || '', r.lot?.label || '', r.c?.start_date || '', r.c?.end_date || '', r.c?.rent_amount || '', r.st.label].map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(';'));
    const blob = new Blob(['\ufeff' + [head.join(';'), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'locataires.csv'; a.click();
  };

  const contractRow = (t: Tenant): TenantContractRow | null => {
    const c = d?.contracts.find((x) => x.tenant_id === t.id && x.status === 'active');
    if (!c) return null;
    return { contract_id: c.id, tenant_id: t.id, property_id: c.property_id, property_title: d?.properties[c.property_id]?.title || '', rent_amount: c.rent_amount, payment_day: c.payment_day || 5, start_date: c.start_date, paid_this_month: d?.paid[c.id] || 0 };
  };

  const chip = (k: Quick, label: string) => <button key={k} onClick={() => setQuick(k)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${quick === k ? 'bg-brand-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{label}</button>;
  const badge = (r: any) => <span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ${r.st.state === 'late' ? 'bg-rose-50 text-rose-700' : r.st.state === 'ok' ? 'bg-emerald-50 text-emerald-700' : r.st.state === 'notice' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{r.st.label}{r.st.days ? ` · ${r.st.days} j` : ''}</span>;
  const properties = d ? Object.values(d.properties) as any[] : [];
  const pct = counts.total ? Math.round((counts.ok / counts.total) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Locataires</h1>
          <p className="mt-0.5 text-xs text-slate-500">Suivez vos locataires, leurs contrats et leurs paiements en toute simplicité.</p>
          {updatedAt && <p className="text-[11px] text-slate-400">Mis à jour le {updatedAt.toLocaleDateString('fr-FR')} à {updatedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</p>}
        </div>
        <Button onClick={() => navigate(`${base}/tenants/create`)} variant="primary" size="md"><Plus className="mr-1.5 h-4 w-4" /> Ajouter un locataire</Button>
      </div>

      <div className="rounded-xl bg-brand-50 p-4 text-sm text-brand-800"><b>Vos locataires, en toute transparence.</b> Contrats, paiements, documents et historique : tout est horodaté et accessible 24h/24.</div>

      {d && d.tenants.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[['Total locataires', String(counts.total), 'biens occupés'], ['À jour', String(counts.ok), `${pct} % à jour`], ['En retard', String(counts.late), counts.late ? 'loyer(s) en retard' : 'aucun retard'], ['Échéances proches', String(counts.soon), 'contrat(s) dans les 6 mois']].map(([l, v, sub]) => (
            <div key={l} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{l}</p><p className="mt-1 text-xl font-extrabold text-ink">{v}</p><p className="text-[11px] text-slate-500">{sub}</p></div>
          ))}
        </div>
      )}

      {d && d.tenants.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1"><Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input type="text" placeholder="Rechercher un locataire, un bien ou #DH-LOC…" value={search} onChange={(e) => setSearch(e.target.value)} className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm focus:border-slate-900 focus:outline-none" /></div>
            <select value={propFilter} onChange={(e) => setPropFilter(e.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-xs"><option value="">Tous les biens</option>{properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {chip('all', 'Tous')}{chip('ok', 'À jour')}{chip('late', 'En retard')}{chip('soon', 'Échéance proche')}
            <label className="ml-2 flex items-center gap-1.5 text-xs text-slate-600"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Anciens locataires (archives)</label>
            <button onClick={() => { setSearch(''); setPropFilter(''); setQuick('all'); setShowArchived(false); }} className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-ink"><RotateCcw className="h-3 w-3" /> Réinitialiser</button>
            <button onClick={exportCsv} className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"><Download className="h-3 w-3" /> Exporter</button>
          </div>
        </div>
      )}

      {counts.late > 0 && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">{counts.late} locataire(s) en retard. Ouvrez leur dossier ou utilisez « Relancer » : chaque relance est enregistrée avec sa date et son heure.</div>
      )}

      {loading ? (
        <div className="space-y-3">{[1, 2, 3].map((i) => <div key={i} className="h-20 animate-pulse rounded-md bg-slate-200" />)}</div>
      ) : !d || d.tenants.length === 0 ? (
        <EmptyState icon={Users} title="Vous n'avez encore aucun locataire" description="Invitez vos locataires par lien ou ajoutez-les : chacun aura un dossier numérique horodaté." actionLabel="Ajouter un locataire" onAction={() => navigate(`${base}/tenants/create`)} />
      ) : filtered.length === 0 ? (
        <div className="rounded-md border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">Aucun locataire ne correspond à ces filtres.</div>
      ) : (
        <ul className="space-y-3">
          {filtered.map((r) => (
            <li key={r.t.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <Link to={`${base}/tenants/${r.t.id}`} className="flex min-w-0 flex-1 gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-extrabold text-brand-700">{String(r.t.full_name).split(/\s+/).slice(0, 2).map((w: string) => w[0]?.toUpperCase()).join('')}</div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{r.t.full_name} <span className="text-[11px] font-semibold text-brand-700">#{r.t.dh_code}</span></p>
                    <p className="truncate text-xs text-slate-500">{r.prop ? `${r.prop.title}${r.lot ? ` — ${r.lot.label}` : ''} #${r.lot?.dh_code || r.prop.dh_code}` : 'Sans contrat'}{r.prop?.city ? ` · ${r.prop.city}` : ''}</p>
                    <p className="text-[11px] text-slate-400">Contrat : {dateFr(r.c?.start_date)} → {r.c?.end_date ? dateFr(r.c.end_date) : 'sans échéance'} · dossier ouvert le {dateFr(r.t.created_at)}</p>
                  </div>
                </Link>
                <div className="text-right">
                  <p className="text-sm font-extrabold text-ink">{r.c ? formatFCFA(r.c.rent_amount) : '—'}<span className="text-[11px] font-normal text-slate-500"> / mois</span></p>
                  <div className="mt-1 space-x-1">{badge(r)}{r.st.endSoon && r.st.state !== 'left' && <span className="inline-block rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">Échéance proche</span>}</div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3">
                <Link to={`${base}/tenants/${r.t.id}`} className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2.5 py-1.5 text-[11px] font-semibold text-brand-700 hover:bg-brand-100"><FolderOpen className="h-3.5 w-3.5" /> Voir le dossier</Link>
                {r.contract && <button onClick={() => setPayFor(r.t)} className="inline-flex items-center gap-1 rounded-md bg-brand-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-brand-700"><Wallet className="h-3.5 w-3.5" /> Payer</button>}
                {r.st.state === 'late' && <button onClick={() => remind(r)} className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"><MessageCircle className="h-3.5 w-3.5" /> Relancer</button>}
                <button onClick={() => copyLink(r.t)} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50" title="Copier le lien personnel du locataire">{copied === r.t.id ? 'Copié' : <><Link2 className="h-3.5 w-3.5" /> Lien</>}</button>
                <button onClick={() => navigate(`${base}/tenants/${r.t.id}/edit`)} className="ml-auto p-1.5 text-slate-400 hover:text-slate-900" title="Modifier"><Edit2 className="h-3.5 w-3.5" /></button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <RecordPaymentModal isOpen={Boolean(payFor)} onClose={() => setPayFor(null)} tenantName={payFor?.full_name || ''} contract={payFor ? contractRow(payFor) : null} onDone={load} />
    </div>
  );
}
