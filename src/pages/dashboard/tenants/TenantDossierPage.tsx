import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import { Archive, ArrowLeft, Download, FileText, MessageCircle, Phone, Receipt, Send, Wallet, Building, Printer } from 'lucide-react';
import { getSupabase } from '../../../services/supabase/client';
import { dossierService, tenantStatus, currentPeriod } from '../../../services/dossier/dossierService';
import { Timeline } from '../../../components/dossier/Timeline';
import { DocumentsPanel } from '../../../components/dossier/DocumentsPanel';
import { LeaseSignaturePanel } from '../../../components/dossier/LeaseSignaturePanel';
import { RecordPaymentModal } from '../../../components/dashboard/RecordPaymentModal';
import { Panel, dateFr } from '../operations/shared';
import { formatFCFA } from '../../../lib/utils';
import { isPaidStatus } from '../../../lib/paymentStatus';
import { printDossier, downloadDossierPdf, type DossierOpts } from '../../../lib/dossierPrint';
import { dialog } from '../../../lib/dialog';
import { useAuth } from '../../../contexts/AuthContext';

const TABS = ['Identité', 'Bien et contrat', 'Paiements', 'Relances', 'Incidents', 'Documents', 'Sortie', 'Historique'] as const;
type Tab = typeof TABS[number];
const METHOD: Record<string, string> = { momo: 'Mobile Money', flooz: 'Flooz', virement: 'Virement', especes: 'Espèces', cheque: 'Chèque' };
const CHANNEL: Record<string, string> = { sms: 'SMS', email: 'E-mail', whatsapp: 'WhatsApp', call: 'Appel', visit: 'Visite', other: 'Autre' };
const KIND: Record<string, string> = { reminder: 'Relance', formal_notice: 'Mise en demeure', promise: 'Promesse de paiement', incident: 'Incident', note: 'Note' };
const stamp = (iso?: string | null) => (iso ? `${new Date(iso).toLocaleDateString('fr-FR')} à ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '—');
const input = 'w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500';
const lab = 'mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500';
const btn = 'inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold';
const primary = `${btn} bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60`;
const outline = `${btn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`;

// Champs du dossier d'identité : colonnes de la table, ou clés du JSON « details ».
const COLS = ['full_name', 'phone', 'email', 'address', 'profession', 'id_card_number', 'emergency_contact_name', 'emergency_contact_phone'] as const;
const DETAILS = ['birth_date', 'birth_place', 'nationality', 'id_type', 'id_expiry', 'whatsapp', 'employer', 'declared_income', 'emergency_relation', 'guarantor_name', 'guarantor_phone', 'guarantor_id', 'rccm', 'ifu', 'rep_name', 'rep_id'] as const;

export function TenantDossierPage() {
  const { id } = useParams();
  const { profile } = useAuth();
  const base = useLocation().pathname.startsWith('/gestion') ? '/gestion' : '/dashboard';
  const [tab, setTab] = useState<Tab>('Identité');
  const [data, setData] = useState<any>(null);
  const [events, setEvents] = useState<any[]>([]);
  const [comms, setComms] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({});
  const [editing, setEditing] = useState(false);
  const [exit, setExit] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [comm, setComm] = useState({ kind: 'reminder', channel: 'whatsapp', content: '', response: '' });

  const load = async () => {
    const sb = getSupabase();
    if (!sb || !id) return;
    const t = await sb.from('tenants').select('*').eq('id', id).maybeSingle();
    if (t.error || !t.data) { setError(t.error?.message || 'Locataire introuvable.'); return; }
    const [c, pays] = await Promise.all([
      sb.from('contracts').select('*, property:properties(id, title, city, neighborhood, address, dh_code, type), lot:rental_lots(label, dh_code)').eq('tenant_id', id).order('start_date', { ascending: false }),
      sb.from('payments').select('*').eq('tenant_id', id).order('payment_date', { ascending: false }),
    ]);
    const contracts = (c.data || []) as any[];
    const propIds = [...new Set(contracts.map((x) => x.property_id))];
    const ivs = propIds.length ? ((await sb.from('interventions').select('*').in('property_id', propIds).order('created_at', { ascending: false })).data || []) : [];
    setData({ tenant: t.data, contracts, payments: pays.data || [], interventions: ivs });
    const d = t.data as any;
    const f: Record<string, any> = { kind: d.kind || 'person' };
    COLS.forEach((k) => (f[k] = d[k] ?? ''));
    DETAILS.forEach((k) => (f[k] = d.details?.[k] ?? ''));
    setForm(f);
    setExit({ exit_notice_date: d.exit_notice_date || '', exit_reason: d.exit_reason || '', exit_date: d.exit_date || '', deposit_amount: d.deposit_amount ?? '', deposit_returned: d.deposit_returned ?? '', deposit_retained: d.deposit_retained ?? '', deposit_note: d.deposit_note || '' });
    dossierService.activity({ tenant_id: id }).then(setEvents).catch(() => setEvents([]));
    dossierService.communications(id).then(setComms).catch(() => setComms([]));
  };
  useEffect(() => { load(); }, [id]);

  const v = useMemo(() => {
    if (!data) return null;
    const t = data.tenant;
    const active = (data.contracts as any[]).find((c) => c.status === 'active');
    const current = active || data.contracts[0];
    const rentPays = (data.payments as any[]).filter((x) => !x.kind || x.kind === 'rent');
    const paidPays = rentPays.filter((x) => isPaidStatus(x.status));
    const period = currentPeriod();
    const paidMonth = active ? paidPays.filter((x) => x.contract_id === active.id && x.period_month === period).reduce((n, x) => n + Number(x.amount), 0) : 0;
    const status = tenantStatus(t, active, paidMonth);
    const totalPaid = paidPays.reduce((n, x) => n + Number(x.amount), 0);
    // Taux de ponctualité : paiements effectués au plus tard le jour d'échéance du mois concerné
    let onTime = 0;
    for (const x of paidPays) {
      const day = (data.contracts as any[]).find((c) => c.id === x.contract_id)?.payment_day || 5;
      const pd = new Date(x.payment_date); const [yy, mm] = String(x.period_month).split('-').map(Number);
      if (pd.getFullYear() < yy || (pd.getFullYear() === yy && (pd.getMonth() + 1 < mm || (pd.getMonth() + 1 === mm && pd.getDate() <= day)))) onTime++;
    }
    const punctuality = paidPays.length ? Math.round((onTime / paidPays.length) * 100) : null;
    const unpaid = active && status.state === 'late' ? Math.max(0, Number(active.rent_amount) - paidMonth) : 0;
    return { t, active, current, paidPays, rentPays, paidMonth, status, totalPaid, punctuality, unpaid, last: paidPays[0] };
  }, [data]);

  if (error) return <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error} <Link to={`${base}/tenants`} className="underline">Retour</Link></div>;
  if (!data || !v) return <div className="h-64 animate-pulse rounded-md bg-slate-200" />;

  const { t, current, active } = v;
  const prop = current?.property;
  const unitLabel = current?.lot?.label;
  const wa = (t.details?.whatsapp || t.phone || '').replace(/[^0-9]/g, '');
  const initials = String(t.full_name || '?').split(/\s+/).slice(0, 2).map((w: string) => w[0]?.toUpperCase()).join('');
  const isCompany = (t.kind || 'person') === 'company';

  const saveIdentity = async () => {
    const sb = getSupabase(); if (!sb) return;
    if (!String(form.full_name).trim() || !String(form.phone).trim()) { await dialog.alert('Le nom et le téléphone sont obligatoires.'); return; }
    setSaving(true);
    const details: Record<string, any> = { ...(t.details || {}) };
    DETAILS.forEach((k) => { details[k] = form[k] === '' ? null : form[k]; });
    const patch: Record<string, any> = { kind: form.kind, details };
    COLS.forEach((k) => { patch[k] = form[k] === '' ? null : form[k]; });
    patch.full_name = form.full_name; patch.phone = form.phone;
    const { error: err } = await sb.from('tenants').update(patch).eq('id', t.id);
    setSaving(false);
    if (err) { await dialog.alert(err.message); return; }
    setEditing(false); load();
  };

  const saveExit = async () => {
    const sb = getSupabase(); if (!sb) return;
    setSaving(true);
    const num = (x: any) => (x === '' || x === null ? null : Number(x));
    const patch = { exit_notice_date: exit.exit_notice_date || null, exit_reason: exit.exit_reason || null, exit_date: exit.exit_date || null, deposit_amount: num(exit.deposit_amount), deposit_returned: num(exit.deposit_returned), deposit_retained: num(exit.deposit_retained), deposit_note: exit.deposit_note || null };
    const { error: err } = await sb.from('tenants').update(patch).eq('id', t.id);
    setSaving(false);
    if (err) { await dialog.alert(err.message); return; }
    await dialog.alert('Informations de sortie enregistrées (horodatées dans l’historique).'); load();
  };

  const archive = async () => {
    if (!(await dialog.confirm('Archiver ce dossier ? Le contrat sera clôturé et le locataire passera en archive. Le dossier et son historique restent consultables (rien n’est effacé).'))) return;
    const sb = getSupabase(); if (!sb) return;
    const today = new Date().toISOString().slice(0, 10);
    const e1 = await sb.from('tenants').update({ archived_at: new Date().toISOString(), status: 'inactive', exit_date: t.exit_date || today }).eq('id', t.id);
    const e2 = await sb.from('contracts').update({ status: 'ended', end_date: today }).eq('tenant_id', t.id).eq('status', 'active');
    if (e1.error || e2.error) { await dialog.alert((e1.error || e2.error)!.message); return; }
    load();
  };

  const addComm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comm.content.trim()) return;
    try {
      await dossierService.addCommunication({ tenant_id: t.id, property_id: current?.property_id, kind: comm.kind, channel: comm.channel, content: comm.content.trim(), response: comm.response.trim() || undefined });
      setComm({ kind: 'reminder', channel: 'whatsapp', content: '', response: '' }); load();
    } catch (err: any) { await dialog.alert(err.message); }
  };

  const remind = async () => {
    const msg = `Bonjour ${t.full_name}, nous vous rappelons que le loyer de ${current ? formatFCFA(current.rent_amount) : ''} pour ${prop?.title || 'votre logement'} est attendu. Merci de régulariser. — ${profile?.full_name || 'Le bailleur'}`;
    window.open(`https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    try { await dossierService.addCommunication({ tenant_id: t.id, property_id: current?.property_id, kind: 'reminder', channel: 'whatsapp', content: msg }); load(); } catch { /* le message est parti, le journal sera réessayé plus tard */ }
  };

  const buildDossier = (): DossierOpts => ({
    title: 'DOSSIER LOCATAIRE', code: t.dh_code || '—', ownerName: profile?.full_name, subtitle: t.full_name,
    sections: [
      { title: 'Identité', rows: [['Locataire', t.full_name], ['Identifiant', `#${t.dh_code}`], ['Téléphone', t.phone], ['E-mail', t.email || '—'], ['Profession', t.profession || '—'], ['Pièce d’identité', t.id_card_number || '—'], ['Dossier créé le', stamp(t.created_at)]] },
      { title: 'Bien et contrat', rows: [['Bien', prop ? `${prop.title} #${prop.dh_code}` : '—'], ['Unité', unitLabel || '—'], ['Loyer mensuel', current ? formatFCFA(current.rent_amount) : '—'], ['Début', dateFr(current?.start_date)], ['Échéance', dateFr(current?.end_date)], ['Statut', v.status.label + (v.status.days ? ` (${v.status.days} j)` : '')], ['Total encaissé', formatFCFA(v.totalPaid)], ['Ponctualité', v.punctuality !== null ? `${v.punctuality} %` : '—']] },
      { title: 'Paiements', table: { head: ['Date', 'Mois', 'Montant', 'Mode'], body: v.rentPays.slice(0, 40).map((x: any) => [dateFr(x.payment_date), x.period_month, formatFCFA(x.amount), METHOD[x.payment_method] || x.payment_method]) } },
      { title: 'Relances et communications', table: { head: ['Date et heure', 'Type', 'Canal', 'Contenu'], body: comms.slice(0, 30).map((c) => [stamp(c.created_at), KIND[c.kind] || c.kind, CHANNEL[c.channel] || c.channel, c.content]) } },
      { title: 'Historique', table: { head: ['Date et heure', 'Événement', 'Auteur', 'Référence'], body: events.slice(0, 30).map((e) => [stamp(e.created_at), e.summary, e.actor_name || 'Système', e.reference]) } },
    ],
  });  const exportPdf = () => downloadDossierPdf(buildDossier()).catch((e) => dialog.alert(`PDF impossible : ${e.message}`));
  const printIt = () => printDossier(buildDossier());


  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const field = (k: string, l: string, type = 'text') => (
    <div key={k}><label className={lab}>{l}</label>{editing ? <input type={type} className={input} value={form[k] ?? ''} onChange={set(k)} /> : <p className="text-sm font-semibold text-ink">{form[k] ? (type === 'date' ? dateFr(form[k]) : form[k]) : <span className="font-normal text-slate-400">Non renseigné</span>}</p>}</div>
  );
  const tabBtn = (x: Tab) => <button key={x} onClick={() => setTab(x)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${tab === x ? 'bg-brand-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{x}</button>;
  const kv = (k: string, val: React.ReactNode) => <div key={k} className="flex justify-between gap-4 border-b border-slate-100 py-2 text-sm"><span className="text-slate-500">{k}</span><span className="text-right font-semibold text-ink">{val}</span></div>;
  const statusCls = v.status.state === 'late' ? 'bg-rose-50 text-rose-700' : v.status.state === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600';
  const finalBalance = (Number(exit.deposit_amount) || 0) - (Number(exit.deposit_returned) || 0) - (Number(exit.deposit_retained) || 0);

  return (
    <div className="space-y-5">
      <div>
        <Link to={`${base}/tenants`} className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" /> Locataires</Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-100 text-lg font-extrabold text-brand-700">{initials}</div>
            <div>
              <p className="text-xs font-bold tracking-wide text-brand-700">LOCATAIRE #{t.dh_code}</p>
              <h1 className="text-xl font-bold tracking-tight text-slate-900">{t.full_name}</h1>
              <p className="text-xs text-slate-500">{prop ? <>Occupe : <Link className="font-semibold text-brand-700 hover:underline" to={`${base}/properties/${prop.id}${current?.lot_id ? `?unit=${current.lot_id}` : ''}`}>{prop.title}{unitLabel ? ` — ${unitLabel}` : ''} #{current?.lot?.dh_code || prop.dh_code}</Link></> : 'Sans contrat en cours'}</p>
              <p className="mt-1 text-[11px] text-slate-400">Dossier créé le {stamp(t.created_at)}{t.archived_at ? ` · archivé le ${stamp(t.archived_at)}` : ''}</p>
            </div>
          </div>
          <span className={`inline-flex h-9 items-center self-start rounded-full px-3 text-xs font-bold ${statusCls}`}>{v.status.label}{v.status.days ? ` · ${v.status.days} jour(s)` : ''}</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href={`tel:${t.phone}`} className={outline}><Phone className="h-3.5 w-3.5" /> Appeler</a>
          <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={outline}><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>
          <button onClick={remind} className={outline}><Send className="h-3.5 w-3.5" /> Relancer</button>
          {active && <button onClick={() => setPayOpen(true)} className={primary}><Wallet className="h-3.5 w-3.5" /> Enregistrer un paiement</button>}
          <Link to={`${base}/contracts`} className={outline}><FileText className="h-3.5 w-3.5" /> Télécharger le bail</Link>
          <Link to={`${base}/receipts`} className={outline}><Receipt className="h-3.5 w-3.5" /> Télécharger les reçus</Link>
          {prop && <Link to={`${base}/properties/${prop.id}`} className={outline}><Building className="h-3.5 w-3.5" /> Voir le bien #{prop.dh_code}</Link>}
          <button onClick={exportPdf} className={outline}><Download className="h-3.5 w-3.5" /> Télécharger PDF</button><button onClick={printIt} className={outline}><Printer className="h-3.5 w-3.5" /> Imprimer</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Dernier paiement', v.last ? `${formatFCFA(v.last.amount)} · ${dateFr(v.last.payment_date)}` : '—'], ['Prochain loyer', active ? formatFCFA(active.rent_amount) : '—'], ['Impayé', v.unpaid ? formatFCFA(v.unpaid) : '0 FCFA'], ['Ponctualité', v.punctuality !== null ? `${v.punctuality} %` : '—']].map(([l, val]) => (
          <div key={l} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-sm font-bold text-ink">{val}</p><p className="text-xs text-slate-500">{l}</p></div>
        ))}
      </div>
      {v.status.endSoon && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{v.status.endSoon}.</div>}

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">{TABS.map(tabBtn)}</div>

      {tab === 'Identité' && (
        <Panel title="Identité du locataire">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {editing ? <select className={`${input} sm:w-60`} value={form.kind} onChange={set('kind')}><option value="person">Personne physique</option><option value="company">Entreprise / commerce</option></select> : <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{isCompany ? 'Entreprise / commerce' : 'Personne physique'}</span>}
            {editing ? <div className="flex gap-2"><button className={primary} disabled={saving} onClick={saveIdentity}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button><button className={outline} onClick={() => { setEditing(false); load(); }}>Annuler</button></div> : <button className={outline} onClick={() => setEditing(true)}>Modifier les informations</button>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field('full_name', isCompany ? 'Raison sociale' : 'Nom et prénoms')}{field('phone', 'Téléphone principal', 'tel')}{field('whatsapp', 'Téléphone WhatsApp', 'tel')}{field('email', 'E-mail', 'email')}
            {!isCompany && <>{field('birth_date', 'Date de naissance', 'date')}{field('birth_place', 'Lieu de naissance')}{field('nationality', 'Nationalité')}</>}
            {field('id_type', 'Type de pièce')}{field('id_card_number', 'Numéro de pièce')}{field('id_expiry', 'Expiration de la pièce', 'date')}
            {field('address', 'Adresse avant l’entrée')}{field('profession', isCompany ? 'Activité' : 'Profession')}{field('employer', 'Employeur / lieu d’activité')}{field('declared_income', 'Revenu déclaré (FCFA)')}
            {isCompany && <>{field('rccm', 'RCCM')}{field('ifu', 'IFU')}{field('rep_name', 'Nom du représentant')}{field('rep_id', 'Pièce du représentant')}</>}
          </div>
          <h3 className="pt-2 text-sm font-bold text-ink">Personne à contacter en urgence</h3>
          <div className="grid gap-4 sm:grid-cols-3">{field('emergency_contact_name', 'Nom')}{field('emergency_relation', 'Lien')}{field('emergency_contact_phone', 'Téléphone', 'tel')}</div>
          <h3 className="pt-2 text-sm font-bold text-ink">Garant / cautionnaire</h3>
          <div className="grid gap-4 sm:grid-cols-3">{field('guarantor_name', 'Nom')}{field('guarantor_phone', 'Téléphone', 'tel')}{field('guarantor_id', 'Pièce d’identité')}</div>
          <p className="text-[11px] text-slate-400">Les copies de pièces d’identité, l’engagement du garant et les justificatifs s’ajoutent dans l’onglet Documents.</p>
        </Panel>
      )}

      {tab === 'Bien et contrat' && (
        <div className="space-y-5">
          <Panel title="Bien occupé et contrat en cours">
            {!current ? <p className="text-sm text-slate-500">Aucun contrat. <Link className="underline" to={`${base}/contracts`}>Créer un contrat</Link></p> : <>
              {kv('Bien', prop ? `${prop.title} #${prop.dh_code}` : '—')}{kv('Unité', unitLabel ? `${unitLabel} #${current.lot?.dh_code}` : '—')}
              {kv('Adresse', [prop?.address, prop?.neighborhood, prop?.city].filter(Boolean).join(', ') || '—')}
              {kv('Début du contrat', dateFr(current.start_date))}{kv('Échéance', dateFr(current.end_date))}
              {kv('Loyer mensuel', formatFCFA(current.rent_amount))}{kv('Jour de paiement', `le ${current.payment_day || 5} de chaque mois`)}
              {kv('Caution versée', current.deposit_amount ? formatFCFA(current.deposit_amount) : '—')}{kv('Statut du contrat', current.status === 'active' ? 'En cours' : 'Terminé')}
            </>}
          </Panel>
          {current && data.tenant && <Panel title="Signature électronique du bail"><LeaseSignaturePanel contract={current} tenant={data.tenant} property={prop} ownerName={profile?.full_name || 'Bailleur'} /></Panel>}
          <Panel title="Contrats du locataire">
            <ul className="divide-y divide-slate-100 text-sm">{data.contracts.map((c: any) => <li key={c.id} className="flex justify-between gap-3 py-2"><span>{c.property?.title} <span className="text-xs text-slate-400">#{c.property?.dh_code}</span></span><span className="text-xs text-slate-500">{dateFr(c.start_date)} → {c.status === 'active' ? 'en cours' : dateFr(c.end_date)}</span></li>)}</ul>
          </Panel>
          <p className="text-xs text-slate-500">État des lieux d’entrée, relevés de compteurs et clés : <Link className="underline" to={`${base}/inspections`}>États des lieux</Link> · <Link className="underline" to={`${base}/meters`}>Compteurs</Link>.</p>
        </div>
      )}

      {tab === 'Paiements' && (
        <Panel title={`Historique des paiements · ${formatFCFA(v.totalPaid)} encaissés`}>
          <div className="grid gap-2 sm:grid-cols-3 text-xs"><div className="rounded-lg bg-slate-50 p-3">Total encaissé<br /><b className="text-sm">{formatFCFA(v.totalPaid)}</b></div><div className="rounded-lg bg-slate-50 p-3">Impayé<br /><b className="text-sm">{formatFCFA(v.unpaid)}</b></div><div className="rounded-lg bg-slate-50 p-3">Taux de ponctualité<br /><b className="text-sm">{v.punctuality !== null ? `${v.punctuality} %` : '—'}</b></div></div>
          {v.rentPays.length === 0 ? <p className="text-sm text-slate-500">Aucun paiement enregistré.</p> : (
            <div className="overflow-x-auto"><table className="min-w-[680px] w-full text-left text-xs"><thead className="text-slate-500"><tr><th className="py-2 pr-3">Enregistré le</th><th className="pr-3">Mois</th><th className="pr-3">Montant</th><th className="pr-3">Mode</th><th>Statut</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{v.rentPays.map((x: any) => <tr key={x.id}><td className="py-2 pr-3">{stamp(x.created_at || x.payment_date)}</td><td className="pr-3">{x.period_month}</td><td className="pr-3 font-semibold">{formatFCFA(x.amount)}</td><td className="pr-3">{METHOD[x.payment_method] || x.payment_method}</td><td>{isPaidStatus(x.status) ? 'Payé' : 'En attente'}</td></tr>)}</tbody></table></div>
          )}
          <p className="text-[11px] text-slate-400">Un paiement enregistré ne se modifie pas : en cas d’erreur, ajoutez une correction (la trace d’origine reste dans l’historique).</p>
        </Panel>
      )}

      {tab === 'Relances' && (
        <div className="space-y-5">
          <form onSubmit={addComm}><Panel title="Enregistrer une relance ou une communication">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className={lab}>Type</label><select className={input} value={comm.kind} onChange={(e) => setComm({ ...comm, kind: e.target.value })}>{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
              <div><label className={lab}>Canal</label><select className={input} value={comm.channel} onChange={(e) => setComm({ ...comm, channel: e.target.value })}>{Object.entries(CHANNEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            </div>
            <div><label className={lab}>Contenu</label><textarea className={input} rows={3} value={comm.content} onChange={(e) => setComm({ ...comm, content: e.target.value })} /></div>
            <div><label className={lab}>Réponse ou promesse du locataire (facultatif)</label><input className={input} value={comm.response} onChange={(e) => setComm({ ...comm, response: e.target.value })} /></div>
            <button type="submit" className={primary}>Enregistrer</button>
          </Panel></form>
          <Panel title="Relances et communications">
            {comms.length === 0 ? <p className="text-sm text-slate-500">Aucune relance enregistrée.</p> : (
              <ul className="divide-y divide-slate-100 text-sm">{comms.map((c) => <li key={c.id} className="py-3"><p className="font-semibold text-ink">{KIND[c.kind] || c.kind} · {CHANNEL[c.channel] || c.channel}</p><p className="text-xs text-slate-500">{stamp(c.created_at)}</p><p className="mt-1 text-slate-600">{c.content}</p>{c.response && <p className="mt-1 text-xs text-slate-500">Réponse : {c.response}</p>}</li>)}</ul>
            )}
          </Panel>
        </div>
      )}

      {tab === 'Incidents' && (
        <Panel title="Incidents, demandes et interventions">
          {data.interventions.length === 0 ? <p className="text-sm text-slate-500">Aucune intervention sur ce logement. <Link className="underline" to={`${base}/interventions`}>Déclarer une intervention</Link></p> : (
            <ul className="divide-y divide-slate-100 text-sm">{data.interventions.map((i: any) => <li key={i.id} className="py-3"><div className="flex justify-between gap-2"><span className="font-semibold text-ink">{i.title}</span><span className="text-xs text-slate-500">{i.status === 'done' ? 'Résolu' : i.status === 'in_progress' ? 'En cours' : i.status === 'cancelled' ? 'Annulé' : 'En attente'}</span></div><p className="text-xs text-slate-500">Déclaré le {stamp(i.created_at)}{i.cost ? ` · coût ${formatFCFA(i.cost)}` : ''}</p></li>)}</ul>
          )}
          <p className="text-[11px] text-slate-400">Les incidents signalés par le locataire peuvent aussi être notés dans l’onglet Relances (type « Incident »).</p>
        </Panel>
      )}

      {tab === 'Documents' && <Panel title="Documents du dossier"><DocumentsPanel tenantId={t.id} propertyId={current?.property_id} onChange={() => dossierService.activity({ tenant_id: t.id }).then(setEvents)} /></Panel>}

      {tab === 'Sortie' && (
        <Panel title="Sortie du locataire">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className={lab}>Date du préavis</label><input type="date" className={input} value={exit.exit_notice_date} onChange={(e) => setExit({ ...exit, exit_notice_date: e.target.value })} /></div>
            <div><label className={lab}>Date de sortie effective</label><input type="date" className={input} value={exit.exit_date} onChange={(e) => setExit({ ...exit, exit_date: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className={lab}>Motif (facultatif)</label><input className={input} value={exit.exit_reason} onChange={(e) => setExit({ ...exit, exit_reason: e.target.value })} /></div>
            <div><label className={lab}>Caution versée (FCFA)</label><input inputMode="numeric" className={input} value={exit.deposit_amount} onChange={(e) => setExit({ ...exit, deposit_amount: e.target.value })} /></div>
            <div><label className={lab}>Restituée (FCFA)</label><input inputMode="numeric" className={input} value={exit.deposit_returned} onChange={(e) => setExit({ ...exit, deposit_returned: e.target.value })} /></div>
            <div><label className={lab}>Retenue (FCFA)</label><input inputMode="numeric" className={input} value={exit.deposit_retained} onChange={(e) => setExit({ ...exit, deposit_retained: e.target.value })} /></div>
            <div><label className={lab}>Motif de la retenue</label><input className={input} value={exit.deposit_note} onChange={(e) => setExit({ ...exit, deposit_note: e.target.value })} /></div>
          </div>
          <p className="text-sm">Solde de la caution : <b>{formatFCFA(finalBalance)}</b> {finalBalance === 0 ? '(soldée)' : finalBalance > 0 ? '(à régler)' : '(trop-perçu)'}</p>
          <div className="flex flex-wrap gap-2"><button className={primary} disabled={saving} onClick={saveExit}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
            {!t.archived_at && <button className={outline} onClick={archive}><Archive className="h-3.5 w-3.5" /> Archiver le dossier</button>}</div>
          <p className="text-[11px] text-slate-400">L’état des lieux de sortie et les relevés de compteurs s’enregistrent dans <Link className="underline" to={`${base}/inspections`}>États des lieux</Link>. Un dossier archivé n’est jamais effacé et reste lié à l’historique du bien.</p>
        </Panel>
      )}

      {tab === 'Historique' && <Panel title="Historique horodaté (non effaçable)"><Timeline events={events} /></Panel>}

      <RecordPaymentModal
        isOpen={payOpen}
        onClose={() => setPayOpen(false)}
        tenantName={t.full_name}
        contract={active ? { contract_id: active.id, tenant_id: t.id, property_id: active.property_id, property_title: prop?.title || '', rent_amount: Number(active.rent_amount), payment_day: active.payment_day || 5, start_date: active.start_date, paid_this_month: v.paidMonth } : null}
        onDone={load}
      />
    </div>
  );
}
