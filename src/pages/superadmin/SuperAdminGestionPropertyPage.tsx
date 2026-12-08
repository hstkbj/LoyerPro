import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Globe, EyeOff, Pencil, ExternalLink, Undo2, Check } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { adminFetch } from '../../services/admin/adminApi';
import { propertyService } from '../../services/properties/propertyService';
import { PageHeader, Panel, fieldClass, labelClass, dateFr } from '../dashboard/operations/shared';
import { typesOf } from '../../lib/catalog';
import { useGeo } from '../../contexts/GeoContext';
import type { Property } from '../../types';

interface Owner { id: string; full_name: string; phone?: string; email?: string; verification_status?: string }
interface Tenant { id: string; full_name: string; phone: string; email?: string }
interface ContractRow { id: string; tenant_id: string; start_date: string; end_date?: string; rent_amount: number; deposit_amount: number; payment_day?: number; status: string; commission_amount?: number; commission_status?: string; tenant?: Tenant | null }
interface PaymentRow { id: string; contract_id?: string; amount: number; payment_date: string; period_month: string; payment_method: string; status: string; tenant?: { full_name: string } | null }

const METHODS: Record<string, string> = { momo: 'MTN MoMo', flooz: 'Moov Flooz', virement: 'Virement', especes: 'Espèces', cheque: 'Chèque' };
const CONTRACT_STATUS: Record<string, string> = { active: 'En cours', ended: 'Terminé', terminated: 'Résilié' };
const btn = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors disabled:opacity-50';
const btnPrimary = `${btn} bg-brand-600 text-white hover:bg-brand-700`;
const btnOutline = `${btn} border border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;

export function SuperAdminGestionPropertyPage({ mode = 'admin' }: { mode?: 'admin' | 'manager' }) {
  const { id } = useParams<{ id: string }>();
  const isManagerMode = mode === 'manager';
  const base = isManagerMode ? '/gestion' : '/superadmin/gestion';
  const [managers, setManagers] = useState<{ id: string; full_name: string; is_suspended?: boolean }[]>([]);
  const { formatPrice } = useGeo();
  const [property, setProperty] = useState<Property | null>(null);
  const [owner, setOwner] = useState<Owner | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  // Nouveau bail
  const [tenantMode, setTenantMode] = useState<'existing' | 'new'>('new');
  const [tenantId, setTenantId] = useState('');
  const [tName, setTName] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [tEmail, setTEmail] = useState('');
  const [rent, setRent] = useState('');
  const [deposit, setDeposit] = useState('');
  const [start, setStart] = useState(new Date().toISOString().slice(0, 10));
  const [payDay, setPayDay] = useState('5');
  const [markRented, setMarkRented] = useState(true);

  // Nouveau paiement
  const [pContract, setPContract] = useState('');
  const [pAmount, setPAmount] = useState('');
  const [pMonth, setPMonth] = useState(new Date().toISOString().slice(0, 7));
  const [pMethod, setPMethod] = useState('momo');
  const [pDate, setPDate] = useState(new Date().toISOString().slice(0, 10));

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !id) return;
    try {
      const prop = await propertyService.getPropertyById(id);
      setProperty(prop);
      if (!prop) return;
      setRent((v) => v || String(prop.price || ''));
      const [o, t, c, p] = await Promise.all([
        supabase.from('profiles').select('id, full_name, phone, email, verification_status').eq('id', prop.user_id).maybeSingle(),
        supabase.from('tenants').select('id, full_name, phone, email').eq('user_id', prop.user_id).order('full_name'),
        supabase.from('contracts').select('*, tenant:tenants(id, full_name, phone, email)').eq('property_id', id).order('created_at', { ascending: false }),
        supabase.from('payments').select('id, contract_id, amount, payment_date, period_month, payment_method, status, tenant:tenants(full_name)').eq('property_id', id).order('payment_date', { ascending: false }).limit(60),
      ]);
      setOwner((o.data as Owner) || null);
      if (!isManagerMode) {
        const m = await supabase.from('profiles').select('id, full_name, is_suspended').eq('role', 'gestionnaire').order('full_name');
        setManagers((m.data || []) as any);
      }
      setTenants((t.data || []) as Tenant[]);
      setContracts((c.data || []) as unknown as ContractRow[]);
      setPayments((p.data || []) as unknown as PaymentRow[]);
      if (t.data?.length) setTenantMode((m) => (m === 'new' && !tName ? 'existing' : m));
    } catch (e: any) { setError(e.message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true); setError(''); setNotice('');
    try { const m = await fn(); if (m) setNotice(m); await load(); }
    catch (e: any) { setError(e.message || 'Erreur'); }
    finally { setBusy(false); }
  };

  if (!property) return <div className="mx-auto max-w-4xl py-12 text-center text-sm text-slate-500">{error || 'Chargement…'}</div>;
  const active = contracts.filter((c) => c.status === 'active');

  const togglePublish = () => run(async () => { await propertyService.updateProperty(property.id, { published: !property.published, is_draft: property.published } as any); return property.published ? 'Annonce retirée du site.' : 'Annonce mise en ligne.'; });
  const setStatus = (status: string) => run(async () => { await propertyService.updateProperty(property.id, { status } as any); return 'Statut mis à jour.'; });
  const assignManager = (managerId: string) => run(async () => {
    await adminFetch('/api/admin/gestion/assign', { method: 'POST', body: JSON.stringify({ property_id: property.id, manager_id: managerId || null }) });
    return managerId ? 'Bien attribué : le gestionnaire a été notifié (push, e-mail, SMS).' : 'Le bien n\'a plus de gestionnaire.';
  });
  const backToPilot = () => {
    if (!window.confirm('Rendre la gestion de ce bien au propriétaire (Daheemo Pilote) ?')) return;
    return run(async () => { await propertyService.updateProperty(property.id, { management_mode: 'pilot' } as any); return 'Le bien est repassé en Daheemo Pilote.'; });
  };

  const addContract = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const supabase = getSupabase()!;
      let tid = tenantId;
      if (tenantMode === 'new') {
        if (tName.trim().length < 2 || tPhone.trim().length < 6) throw new Error('Nom et téléphone du locataire requis.');
        const { data, error: te } = await supabase.from('tenants').insert({ user_id: property.user_id, full_name: tName.trim(), phone: tPhone.trim(), email: tEmail.trim() || null }).select('id').single();
        if (te) throw te;
        tid = data.id;
      }
      if (!tid) throw new Error('Choisissez un locataire.');
      if (!Number(rent) || Number(rent) <= 0) throw new Error('Indiquez le loyer.');
      const { error: ce } = await supabase.from('contracts').insert({
        user_id: property.user_id, property_id: property.id, tenant_id: tid, start_date: start,
        rent_amount: Number(rent), deposit_amount: Number(deposit) || 0, payment_day: Number(payDay) || 5, status: 'active',
      });
      if (ce) throw ce;
      if (markRented) await propertyService.updateProperty(property.id, { status: 'rented' } as any);
      setTName(''); setTPhone(''); setTEmail(''); setTenantId('');
      return 'Bail créé pour le propriétaire.';
    });
  };

  const endContract = (c: ContractRow) => {
    if (!window.confirm('Mettre fin à ce bail ?')) return;
    return run(async () => {
      const supabase = getSupabase()!;
      const { error: e } = await supabase.from('contracts').update({ status: 'terminated', end_date: new Date().toISOString().slice(0, 10) }).eq('id', c.id);
      if (e) throw e;
      if (active.length <= 1) await propertyService.updateProperty(property.id, { status: 'available' } as any);
      return 'Bail terminé, le bien repasse disponible.';
    });
  };

  const addPayment = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const supabase = getSupabase()!;
      const c = contracts.find((x) => x.id === pContract);
      if (!c) throw new Error('Choisissez le bail concerné.');
      if (!Number(pAmount) || Number(pAmount) <= 0) throw new Error('Indiquez le montant reçu.');
      const { error: e2 } = await supabase.from('payments').insert({
        user_id: property.user_id, contract_id: c.id, property_id: property.id, tenant_id: c.tenant_id,
        amount: Number(pAmount), payment_date: pDate, period_month: pMonth, payment_method: pMethod, status: 'received',
      });
      if (e2) throw e2;
      setPAmount('');
      return 'Loyer enregistré.';
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link to={base} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-brand-700"><ArrowLeft className="h-4 w-4" /> {isManagerMode ? 'Mes biens confiés' : 'Daheemo Gestion'}</Link>
      <PageHeader title={property.title} description={`${typesOf(property).join(' · ')} · ${property.city} · ${formatPrice(property.price)}/mois`} />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</div>}

      <Panel title="Annonce et propriétaire">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Propriétaire</p>
            <p className="font-semibold text-ink">{owner?.full_name || '—'}</p>
            <p className="text-xs text-slate-600">{[owner?.phone, owner?.email].filter(Boolean).join(' · ')}</p>
            <p className="text-xs text-slate-500">Vérification : {owner?.verification_status === 'verified' ? 'validé' : owner?.verification_status === 'pending' ? 'en attente' : 'non vérifié'}{' '}
              <Link to={isManagerMode ? '/gestion/owners' : '/superadmin/users'} className="font-semibold text-brand-700 hover:underline">Voir les documents</Link></p>
          </div>
          <div className="space-y-2">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              {property.published ? <><Globe className="h-4 w-4 text-brand-600" /> En ligne</> : <><EyeOff className="h-4 w-4 text-slate-500" /> Brouillon (non visible)</>}
            </p>
            {!isManagerMode && (
              <div>
                <label htmlFor="gp-manager" className={labelClass}>Gestionnaire</label>
                <select id="gp-manager" className={fieldClass} value={property.manager_id || ''} disabled={busy} onChange={(e) => assignManager(e.target.value)}>
                  <option value="">Non attribué</option>
                  {managers.map((m) => <option key={m.id} value={m.id} disabled={m.is_suspended}>{m.full_name}{m.is_suspended ? ' (suspendu)' : ''}</option>)}
                </select>
              </div>
            )}
            <div>
              <label htmlFor="gp-status" className={labelClass}>Statut du bien</label>
              <select id="gp-status" className={fieldClass} value={property.status} disabled={busy} onChange={(e) => setStatus(e.target.value)}>
                <option value="available">Disponible</option>
                <option value="rented">Loué</option>
                <option value="maintenance">En travaux</option>
              </select>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <button type="button" disabled={busy} onClick={togglePublish} className={btnPrimary}>{property.published ? 'Retirer du site' : 'Mettre en ligne'}</button>
          <Link to={`${base}/${property.id}/edit`} className={btnOutline}><Pencil className="h-3.5 w-3.5" /> Modifier l'annonce</Link>
          {property.published && <a href={`/properties/${property.slug || property.id}`} target="_blank" rel="noreferrer" className={btnOutline}><ExternalLink className="h-3.5 w-3.5" /> Voir en ligne</a>}
          {!isManagerMode && <button type="button" disabled={busy} onClick={backToPilot} className={btnOutline}><Undo2 className="h-3.5 w-3.5" /> Rendre au propriétaire</button>}
        </div>
      </Panel>

      <Panel title="Baux et locataires">
        {contracts.length === 0 ? <p className="text-xs text-slate-500">Aucun bail pour ce bien.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500"><tr><th className="p-2">Locataire</th><th className="p-2">Début</th><th className="p-2">Loyer</th><th className="p-2">Commission</th><th className="p-2">Statut</th><th className="p-2" /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {contracts.map((c) => (
                  <tr key={c.id}>
                    <td className="p-2"><span className="font-semibold text-ink">{c.tenant?.full_name || '—'}</span><br /><span className="text-slate-500">{c.tenant?.phone}</span></td>
                    <td className="p-2 whitespace-nowrap">{dateFr(c.start_date)}</td>
                    <td className="p-2 whitespace-nowrap">{formatPrice(c.rent_amount)}</td>
                    <td className="p-2 whitespace-nowrap">{c.commission_amount ? `${formatPrice(c.commission_amount)} (${c.commission_status === 'paid' ? 'payée' : c.commission_status === 'waived' ? 'offerte' : 'à payer'})` : '—'}</td>
                    <td className="p-2">{CONTRACT_STATUS[c.status] || c.status}</td>
                    <td className="p-2 text-right">{c.status === 'active' && <button type="button" disabled={busy} onClick={() => endContract(c)} className="font-semibold text-rose-600 hover:underline">Terminer</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <form onSubmit={addContract} className="space-y-3 border-t border-slate-100 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Nouveau bail</h3>
          <div className="flex gap-2" role="tablist" aria-label="Locataire">
            {(['existing', 'new'] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={tenantMode === m} disabled={m === 'existing' && tenants.length === 0} onClick={() => setTenantMode(m)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium disabled:opacity-40 ${tenantMode === m ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                {m === 'existing' ? 'Locataire existant' : 'Nouveau locataire'}
              </button>
            ))}
          </div>
          {tenantMode === 'existing' ? (
            <div>
              <label htmlFor="gp-tenant" className={labelClass}>Locataire</label>
              <select id="gp-tenant" className={fieldClass} value={tenantId} onChange={(e) => setTenantId(e.target.value)}>
                <option value="">Choisir…</option>
                {tenants.map((t) => <option key={t.id} value={t.id}>{t.full_name} — {t.phone}</option>)}
              </select>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <div><label htmlFor="gp-tn" className={labelClass}>Nom complet</label><input id="gp-tn" className={fieldClass} value={tName} onChange={(e) => setTName(e.target.value)} /></div>
              <div><label htmlFor="gp-tp" className={labelClass}>Téléphone</label><input id="gp-tp" className={fieldClass} value={tPhone} onChange={(e) => setTPhone(e.target.value)} /></div>
              <div><label htmlFor="gp-te" className={labelClass}>E-mail (facultatif)</label><input id="gp-te" type="email" className={fieldClass} value={tEmail} onChange={(e) => setTEmail(e.target.value)} /></div>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-4">
            <div><label htmlFor="gp-rent" className={labelClass}>Loyer mensuel</label><input id="gp-rent" type="number" min="0" className={fieldClass} value={rent} onChange={(e) => setRent(e.target.value)} /></div>
            <div><label htmlFor="gp-dep" className={labelClass}>Caution</label><input id="gp-dep" type="number" min="0" className={fieldClass} value={deposit} onChange={(e) => setDeposit(e.target.value)} /></div>
            <div><label htmlFor="gp-start" className={labelClass}>Début du bail</label><input id="gp-start" type="date" className={fieldClass} value={start} onChange={(e) => setStart(e.target.value)} /></div>
            <div><label htmlFor="gp-day" className={labelClass}>Jour de paiement</label><input id="gp-day" type="number" min="1" max="31" className={fieldClass} value={payDay} onChange={(e) => setPayDay(e.target.value)} /></div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={markRented} onChange={(e) => setMarkRented(e.target.checked)} className="rounded text-brand-600" /> Marquer le bien comme loué</label>
          <button type="submit" disabled={busy} className={btnPrimary}><Check className="h-3.5 w-3.5" /> Créer le bail</button>
          <p className="text-[11px] text-slate-500">La commission Daheemo du contrat est calculée automatiquement d'après le taux défini dans « Commissions & Gestion ».</p>
        </form>
      </Panel>

      <Panel title="Loyers">
        {payments.length === 0 ? <p className="text-xs text-slate-500">Aucun loyer enregistré.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500"><tr><th className="p-2">Date</th><th className="p-2">Mois</th><th className="p-2">Locataire</th><th className="p-2">Montant</th><th className="p-2">Moyen</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}><td className="p-2 whitespace-nowrap">{dateFr(p.payment_date)}</td><td className="p-2">{p.period_month}</td><td className="p-2">{p.tenant?.full_name || '—'}</td><td className="p-2 font-semibold whitespace-nowrap">{formatPrice(p.amount)}</td><td className="p-2">{METHODS[p.payment_method] || p.payment_method}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {active.length > 0 && (
          <form onSubmit={addPayment} className="space-y-3 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Enregistrer un loyer reçu</h3>
            <div className="grid gap-3 sm:grid-cols-5">
              <div className="sm:col-span-2">
                <label htmlFor="gp-pc" className={labelClass}>Bail</label>
                <select id="gp-pc" className={fieldClass} value={pContract} onChange={(e) => { setPContract(e.target.value); const c = contracts.find((x) => x.id === e.target.value); if (c) setPAmount(String(c.rent_amount)); }}>
                  <option value="">Choisir…</option>
                  {active.map((c) => <option key={c.id} value={c.id}>{c.tenant?.full_name || 'Locataire'} — {formatPrice(c.rent_amount)}</option>)}
                </select>
              </div>
              <div><label htmlFor="gp-pa" className={labelClass}>Montant</label><input id="gp-pa" type="number" min="0" className={fieldClass} value={pAmount} onChange={(e) => setPAmount(e.target.value)} /></div>
              <div><label htmlFor="gp-pm" className={labelClass}>Mois</label><input id="gp-pm" type="month" className={fieldClass} value={pMonth} onChange={(e) => setPMonth(e.target.value)} /></div>
              <div><label htmlFor="gp-pd" className={labelClass}>Reçu le</label><input id="gp-pd" type="date" className={fieldClass} value={pDate} onChange={(e) => setPDate(e.target.value)} /></div>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="gp-pmeth" className={labelClass}>Moyen de paiement</label>
                <select id="gp-pmeth" className={fieldClass} value={pMethod} onChange={(e) => setPMethod(e.target.value)}>
                  {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <button type="submit" disabled={busy} className={btnPrimary}><Check className="h-3.5 w-3.5" /> Enregistrer</button>
            </div>
          </form>
        )}
      </Panel>
    </div>
  );
}
