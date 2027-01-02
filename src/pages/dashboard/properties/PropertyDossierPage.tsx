import { dialog } from '../../../lib/dialog';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Building, Download, Edit2, MapPin, Printer } from 'lucide-react';
import { getSupabase } from '../../../services/supabase/client';
import { dossierService, tenantStatus, currentPeriod } from '../../../services/dossier/dossierService';
import { Timeline } from '../../../components/dossier/Timeline';
import { DocumentsPanel } from '../../../components/dossier/DocumentsPanel';
import { PhotosPanel } from '../../../components/dossier/PhotosPanel';
import { PropertyValuePanel } from '../../../components/dossier/PropertyValuePanel';
import { Panel, dateFr } from '../operations/shared';
import { formatFCFA } from '../../../lib/utils';
import { isPaidStatus } from '../../../lib/paymentStatus';
import { printDossier, downloadDossierPdf, type DossierOpts } from '../../../lib/dossierPrint';
import { typesOf } from '../../../lib/catalog';
import { useAuth } from '../../../contexts/AuthContext';

const TABS = ['Identité', 'Locataire', 'Paiements', 'Documents', 'Historique', 'Finances', 'Interventions'] as const;
type Tab = typeof TABS[number];
const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
const METHOD: Record<string, string> = { momo: 'Mobile Money', flooz: 'Flooz', virement: 'Virement', especes: 'Espèces', cheque: 'Chèque' };
const IV_STATUS: Record<string, string> = { open: 'Ouverte', in_progress: 'En cours', done: 'Terminée', cancelled: 'Annulée' };
const stamp = (iso?: string | null) => (iso ? `${new Date(iso).toLocaleDateString('fr-FR')} à ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '—');

export function PropertyDossierPage() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const unitId = sp.get('unit');
  const navigate = useNavigate();
  const { profile } = useAuth();
  const base = useLocation().pathname.startsWith('/gestion') ? '/gestion' : '/dashboard';
  const [tab, setTab] = useState<Tab>('Identité');
  const [data, setData] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [error, setError] = useState('');

  const load = async () => {
    const sb = getSupabase();
    if (!sb || !id) return;
    const [p, lots, contracts, pays, exps, ivs, insp] = await Promise.all([
      sb.from('properties').select('*').eq('id', id).maybeSingle(),
      sb.from('rental_lots').select('*').eq('property_id', id).order('created_at'),
      sb.from('contracts').select('*, tenant:tenants(*)').eq('property_id', id).order('start_date', { ascending: false }),
      sb.from('payments').select('*').eq('property_id', id).order('payment_date', { ascending: false }),
      sb.from('expenses').select('*').eq('property_id', id).order('expense_date', { ascending: false }),
      sb.from('interventions').select('*').eq('property_id', id).order('created_at', { ascending: false }),
      sb.from('property_inspections').select('*').eq('property_id', id).order('inspected_on', { ascending: false }),
    ]);
    if (p.error || !p.data) { setError(p.error?.message || 'Bien introuvable.'); return; }
    setData({ property: p.data, lots: lots.data || [], contracts: contracts.data || [], payments: pays.data || [], expenses: exps.data || [], interventions: ivs.data || [], inspections: insp.data || [] });
    dossierService.activity({ property_id: id }).then(setEvents).catch(() => setEvents([]));
  };
  useEffect(() => { load(); }, [id]);

  const view = useMemo(() => {
    if (!data) return null;
    const lot = unitId ? (data.lots as any[]).find((l) => l.id === unitId) : null;
    const contracts = (data.contracts as any[]).filter((c) => !lot || c.lot_id === lot.id);
    const contractIds = new Set(contracts.map((c) => c.id));
    const payments = (data.payments as any[]).filter((x) => !lot || contractIds.has(x.contract_id));
    const active = contracts.filter((c) => c.status === 'active');
    const period = currentPeriod();
    const paidByContract: Record<string, number> = {};
    for (const x of payments) if (x.period_month === period && (!x.kind || x.kind === 'rent') && isPaidStatus(x.status)) paidByContract[x.contract_id] = (paidByContract[x.contract_id] || 0) + Number(x.amount);
    const units = lot ? lot.unit_count : (data.lots as any[]).reduce((n, l) => n + l.unit_count, 0) || 1;
    const occupied = active.length;
    const hasNotice = active.some((c) => c.tenant?.exit_notice_date);
    const openWorks = (data.interventions as any[]).some((i) => ['open', 'in_progress'].includes(i.status));
    const status = openWorks && !occupied ? 'En travaux' : hasNotice ? 'En préavis' : occupied >= units ? 'Occupé' : occupied > 0 ? 'Partiellement occupé' : 'Libre';
    const monthlyRents = lot ? Number(lot.rent_amount) * lot.unit_count : (data.lots as any[]).length ? (data.lots as any[]).reduce((n, l) => n + l.unit_count * (Number(l.rent_amount) + Number(l.charges_amount || 0)), 0) : Number(data.property.price || 0);
    const collected = payments.filter((x) => isPaidStatus(x.status)).reduce((n, x) => n + Number(x.amount), 0);
    const spent = (data.expenses as any[]).reduce((n, x) => n + Number(x.amount), 0);
    const late = active.filter((c) => tenantStatus(c.tenant || {}, c, paidByContract[c.id] || 0).state === 'late');
    // Revenus des 12 derniers mois
    const byMonth: Record<string, number> = {};
    for (const x of payments) if (isPaidStatus(x.status)) byMonth[x.period_month] = (byMonth[x.period_month] || 0) + Number(x.amount);
    const months: { key: string; label: string; v: number }[] = [];
    const now = new Date();
    for (let i = 11; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); const key = d.toISOString().slice(0, 7); months.push({ key, label: MONTHS[d.getMonth()], v: byMonth[key] || 0 }); }
    const yearKey = String(now.getFullYear());
    const yearIncome = payments.filter((x) => isPaidStatus(x.status) && String(x.period_month).startsWith(yearKey)).reduce((n, x) => n + Number(x.amount), 0);
    const yearSpent = (data.expenses as any[]).filter((x) => String(x.expense_date).startsWith(yearKey)).reduce((n, x) => n + Number(x.amount), 0);
    return { lot, contracts, payments, active, paidByContract, units, occupied, status, monthlyRents, collected, spent, late, months, yearIncome, yearSpent };
  }, [data, unitId]);

  if (error) return <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error} <Link to={`${base}/properties`} className="underline">Retour</Link></div>;
  if (!data || !view) return <div className="h-64 animate-pulse rounded-md bg-slate-200" />;

  const p = data.property;
  const canEdit = !!profile?.id && p.user_id === profile.id;
  const readOnly = !canEdit && base === '/dashboard';
  const code = view.lot?.dh_code || p.dh_code || '—';
  const title = view.lot ? `${p.title} — ${view.lot.label}` : p.title;
  const maxMonth = Math.max(1, ...view.months.map((m) => m.v));
  const roi = p.purchase_price ? (view.yearIncome - view.yearSpent) / Number(p.purchase_price) * 100 : null;

  const buildDossier = (): DossierOpts => ({
    title: view.lot ? 'FICHE UNITÉ' : 'FICHE DU BIEN', code, ownerName: profile?.full_name, subtitle: title,
    sections: [
      { title: 'Identité', rows: [
        ['Identifiant', `#${code}`], ['Nom', title], ['Type', typesOf(p).join(', ')], ['Adresse', [p.address, p.neighborhood, p.city, p.country].filter(Boolean).join(', ')],
        ['Statut', view.status], ['Unités / occupées', `${view.units} / ${view.occupied}`], ['Loyers mensuels', formatFCFA(view.monthlyRents)],
        ['Fiche créée le', stamp(p.created_at)], ['Dernière modification', stamp(p.updated_at || p.created_at)],
      ] },
      { title: 'Locataires en cours', table: { head: ['Locataire', 'Code', 'Loyer', 'Début', 'Échéance'], body: view.active.map((c: any) => [c.tenant?.full_name || '—', c.tenant?.dh_code || '—', formatFCFA(c.rent_amount), dateFr(c.start_date), dateFr(c.end_date)]) } },
      { title: 'Derniers paiements', table: { head: ['Date', 'Mois', 'Montant', 'Mode'], body: view.payments.slice(0, 25).map((x: any) => [dateFr(x.payment_date), x.period_month, formatFCFA(x.amount), METHOD[x.payment_method] || x.payment_method]) } },
      { title: 'Historique (20 derniers événements)', table: { head: ['Date et heure', 'Événement', 'Auteur', 'Référence'], body: events.slice(0, 20).map((e) => [stamp(e.created_at), e.summary, e.actor_name || 'Système', e.reference]) } },
    ],
  });  const exportPdf = () => downloadDossierPdf(buildDossier()).catch((e) => dialog.alert(`PDF impossible : ${e.message}`));
  const printIt = () => printDossier(buildDossier());


  const tabCls = (t: Tab) => `shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${tab === t ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`;
  const tabBtn = (t: Tab) => <button key={t} onClick={() => setTab(t)} className={tabCls(t)}>{t}</button>;
  const kv = (k: string, v: React.ReactNode) => <div key={k} className="flex justify-between gap-4 border-b border-slate-100 py-2 text-sm"><span className="text-slate-500">{k}</span><span className="text-right font-semibold text-ink">{v}</span></div>;

  return (
    <div className="space-y-5">
      <div>
        <Link to={view.lot ? `${base}/properties/${p.id}` : `${base}/properties`} onClick={() => view.lot && setSp({})} className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" /> {view.lot ? `Retour à la fiche mère #${p.dh_code}` : 'Mes biens'}</Link>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-4">
            <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100">
              {p.photos?.[0] ? <img src={p.photos[0]} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-400"><Building className="h-7 w-7" /></div>}
            </div>
            <div>
              <p className="text-xs font-bold tracking-wide text-brand-700">{view.lot ? 'UNITÉ' : 'BIEN'} #{code}</p>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3 w-3" /> {[p.neighborhood, p.city].filter(Boolean).join(', ')}</p>
              <p className="mt-1 text-[11px] text-slate-400">Créée le {stamp(p.created_at)} · modifiée le {stamp(p.updated_at || p.created_at)}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className={`inline-flex h-9 items-center rounded-full px-3 text-xs font-bold ${view.status === 'Occupé' ? 'bg-emerald-50 text-emerald-700' : view.status === 'Libre' ? 'bg-amber-50 text-amber-700' : 'bg-sky-50 text-sky-700'}`}>{view.status}</span>
            <button onClick={exportPdf} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Download className="h-3.5 w-3.5" /> Télécharger PDF</button><button onClick={printIt} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Printer className="h-3.5 w-3.5" /> Imprimer</button>
            <button onClick={() => navigate(`${base}/properties/${p.id}/edit`)} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Edit2 className="h-3.5 w-3.5" /> Modifier</button>
          </div>
        </div>
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">{TABS.map(tabBtn)}</div>

      {tab === 'Identité' && (
        <div className="space-y-5">
          <Panel title="Informations essentielles">
            {kv('Type', typesOf(p).join(' · '))}{kv('Adresse', [p.address, p.neighborhood, p.city].filter(Boolean).join(', ') || '—')}
            {kv('Pièces', p.rooms ?? p.bedrooms ?? '—')}{kv('Surface bâtie', p.surface ? `${p.surface} m²` : '—')}
            {kv('État général', p.property_condition || '—')}{kv(view.lot ? 'Loyer / unité' : 'Loyers mensuels', formatFCFA(view.lot ? Number(view.lot.rent_amount) : view.monthlyRents))}
            {kv('Équipements et sécurité', (p.amenities || []).join(', ') || '—')}
            {kv('Localisation GPS', p.latitude && p.longitude ? <a className="text-brand-700 underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${p.latitude},${p.longitude}`}>Voir sur la carte</a> : <a className="text-brand-700 underline" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/${encodeURIComponent([p.address, p.neighborhood, p.city].filter(Boolean).join(' '))}`}>Rechercher sur la carte</a>)}
            {p.description && <p className="pt-3 text-sm text-slate-600">{p.description}</p>}
          </Panel>
          {p.photos?.length > 1 && (
            <Panel title="Galerie photos"><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{p.photos.map((u: string) => <img key={u} src={u} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-md object-cover" />)}</div></Panel>
          )}
          {!view.lot && canEdit && <Panel title="Position GPS du bien"><PropertyValuePanel property={p} field="gps" canEdit={canEdit} onSaved={load} /></Panel>}
          <Panel title="Photos horodatées du bien"><PhotosPanel readOnly={readOnly} propertyId={p.id} kinds={['photo']} onChange={() => dossierService.activity({ property_id: p.id }).then(setEvents)} /></Panel>
          {!view.lot && data.lots.length > 0 && (
            <Panel title={`Fiche mère · ${view.units} unité(s) · ${view.occupied} occupée(s) · taux d'occupation ${view.units ? Math.round((view.occupied / view.units) * 100) : 0} %`}>
              <ul className="grid gap-2 sm:grid-cols-2">
                {data.lots.map((l: any) => {
                  const occ = (data.contracts as any[]).filter((c) => c.lot_id === l.id && c.status === 'active').length;
                  return (
                    <li key={l.id}>
                      <button onClick={() => { setSp({ unit: l.id }); setTab('Identité'); }} className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-left hover:border-brand-300 hover:bg-brand-50/40">
                        <div><p className="text-xs font-bold text-brand-700">#{l.dh_code}</p><p className="text-sm font-semibold text-ink">{l.label}{l.unit_count > 1 ? ` ×${l.unit_count}` : ''}</p><p className="text-xs text-slate-500">{formatFCFA(Number(l.rent_amount))} / mois · {occ}/{l.unit_count} occupée(s)</p></div>
                        <span className="text-xs font-semibold text-brand-700">Ouvrir →</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
          <Panel title="États des lieux">
            {data.inspections.length === 0 ? <p className="text-sm text-slate-500">Aucun état des lieux enregistré. <Link className="underline" to={`${base}/inspections`}>Ajouter</Link></p> : (
              <ul className="divide-y divide-slate-100 text-sm">{data.inspections.map((i: any) => <li key={i.id} className="flex justify-between py-2"><span>{i.kind === 'entry' ? 'Entrée' : 'Sortie'} · {dateFr(i.inspected_on)}</span><span className="text-slate-500">enregistré le {stamp(i.created_at)}</span></li>)}</ul>
            )}
          </Panel>
        </div>
      )}

      {tab === 'Locataire' && (
        <div className="space-y-5">
          <Panel title="Locataires actuels">
            {view.active.length === 0 ? <p className="text-sm text-slate-500">Aucun locataire actif sur {view.lot ? 'cette unité' : 'ce bien'}. <Link className="underline" to={`${base}/invitations`}>Inviter un locataire</Link></p> : (
              <ul className="divide-y divide-slate-100">
                {view.active.map((c: any) => {
                  const st = tenantStatus(c.tenant || {}, c, view.paidByContract[c.id] || 0);
                  return (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <div><Link to={`${base}/tenants/${c.tenant_id}`} className="font-semibold text-ink hover:text-brand-700">{c.tenant?.full_name}</Link> <span className="text-xs text-slate-400">#{c.tenant?.dh_code}</span>
                        <p className="text-xs text-slate-500">{c.tenant?.phone} · loyer {formatFCFA(c.rent_amount)} · début {dateFr(c.start_date)} · échéance {dateFr(c.end_date)}</p></div>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${st.state === 'late' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>{st.label}{st.days ? ` · ${st.days} j` : ''}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
          <Panel title="Historique des occupants">
            {view.contracts.length === 0 ? <p className="text-sm text-slate-500">Aucun occupant enregistré.</p> : (
              <ul className="divide-y divide-slate-100 text-sm">{view.contracts.map((c: any) => <li key={c.id} className="flex justify-between gap-3 py-2"><Link to={`${base}/tenants/${c.tenant_id}`} className="font-medium hover:text-brand-700">{c.tenant?.full_name}</Link><span className="text-xs text-slate-500">{dateFr(c.start_date)} → {c.tenant?.exit_date ? dateFr(c.tenant.exit_date) : c.status === 'active' ? 'en cours' : dateFr(c.end_date)}</span></li>)}</ul>
            )}
          </Panel>
        </div>
      )}

      {tab === 'Paiements' && (
        <Panel title={`Historique des loyers · ${formatFCFA(view.collected)} encaissés`}>
          {view.late.length > 0 && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{view.late.length} loyer(s) en retard ce mois-ci.</div>}
          {view.payments.length === 0 ? <p className="text-sm text-slate-500">Aucun paiement enregistré.</p> : (
            <div className="overflow-x-auto"><table className="min-w-[680px] w-full text-left text-xs"><thead className="text-slate-500"><tr><th className="py-2 pr-3">Date et heure</th><th className="pr-3">Mois</th><th className="pr-3">Montant</th><th className="pr-3">Mode</th><th>Statut</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{view.payments.map((x: any) => <tr key={x.id}><td className="py-2 pr-3">{stamp(x.created_at || x.payment_date)}</td><td className="pr-3">{x.period_month}</td><td className="pr-3 font-semibold">{formatFCFA(x.amount)}</td><td className="pr-3">{METHOD[x.payment_method] || x.payment_method}</td><td>{isPaidStatus(x.status) ? 'Payé' : 'En attente'}</td></tr>)}</tbody></table></div>
          )}
          <Link to={`${base}/receipts`} className="text-xs font-semibold text-brand-700 underline">Voir et télécharger les quittances</Link>
        </Panel>
      )}

      {tab === 'Documents' && <Panel title="Documents du bien"><DocumentsPanel readOnly={readOnly} propertyId={p.id} onChange={() => dossierService.activity({ property_id: p.id }).then(setEvents)} /></Panel>}

      {tab === 'Historique' && <Panel title="Historique horodaté (non effaçable)"><Timeline events={events} /></Panel>}

      {tab === 'Finances' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[['Loyers encaissés', formatFCFA(view.collected)], ['Dépenses', formatFCFA(view.spent)], [`Revenus ${new Date().getFullYear()}`, formatFCFA(view.yearIncome)], ['Résultat net', formatFCFA(view.collected - view.spent)]].map(([l, v]) => (
              <div key={l} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-base font-bold text-ink">{v}</p><p className="text-xs text-slate-500">{l}</p></div>
            ))}
          </div>
          <Panel title="Revenus des 12 derniers mois">
            <div className="flex h-40 items-end gap-1.5">{view.months.map((m) => (
              <div key={m.key} className="flex flex-1 flex-col items-center gap-1" title={`${m.key} : ${formatFCFA(m.v)}`}>
                <div className="w-full rounded-t bg-brand-500/80" style={{ height: `${Math.max(2, (m.v / maxMonth) * 100)}%` }} /><span className="text-[9px] text-slate-500">{m.label}</span>
              </div>))}</div>
          </Panel>
          <Panel title="Indicateurs">
            {kv('Loyers mensuels attendus', formatFCFA(view.monthlyRents))}{kv('Revenus annuels attendus', formatFCFA(view.monthlyRents * 12))}
            {kv('Impayés ce mois', `${view.late.length} loyer(s)`)}{kv('Rentabilité estimée', roi !== null ? `${roi.toFixed(1)} % / an` : 'Renseignez le prix d’achat ci-dessus pour la calculer')}
          </Panel>
          {canEdit && <Panel title="Prix d'achat (pour calculer la rentabilité)"><PropertyValuePanel property={p} field="price" canEdit={canEdit} onSaved={load} /></Panel>}
          <Panel title="Dépenses liées au bien">
            {data.expenses.length === 0 ? <p className="text-sm text-slate-500">Aucune dépense. <Link className="underline" to={`${base}/expenses`}>Ajouter une dépense</Link></p> : (
              <ul className="divide-y divide-slate-100 text-sm">{data.expenses.map((x: any) => <li key={x.id} className="flex justify-between gap-3 py-2"><span>{x.description} <span className="text-xs text-slate-400">{dateFr(x.expense_date)}</span></span><span className="font-semibold">{formatFCFA(x.amount)}</span></li>)}</ul>
            )}
          </Panel>
        </div>
      )}

      {tab === 'Interventions' && (
        <Panel title="Réparations, travaux, entretien et incidents">
          {data.interventions.length === 0 ? <p className="text-sm text-slate-500">Aucune intervention. <Link className="underline" to={`${base}/interventions`}>Déclarer une intervention</Link></p> : (
            <ul className="divide-y divide-slate-100 text-sm">{data.interventions.map((i: any) => (
              <li key={i.id} className="py-3"><div className="flex flex-wrap justify-between gap-2"><span className="font-semibold text-ink">{i.title}</span><span className="text-xs font-semibold text-slate-600">{IV_STATUS[i.status] || i.status}</span></div>
                <p className="text-xs text-slate-500">Déclarée le {stamp(i.created_at)}{i.resolved_at ? ` · résolue le ${stamp(i.resolved_at)}` : ''}{i.cost ? ` · coût ${formatFCFA(i.cost)}` : ''}</p>{i.description && <p className="mt-1 text-xs text-slate-600">{i.description}</p>}
                <details className="mt-2 rounded-lg border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-semibold text-brand-700">Photos avant / après</summary><div className="mt-3"><PhotosPanel readOnly={readOnly} propertyId={p.id} interventionId={i.id} kinds={['photo_avant', 'photo_apres']} /></div></details></li>))}</ul>
          )}
        </Panel>
      )}
    </div>
  );
}
