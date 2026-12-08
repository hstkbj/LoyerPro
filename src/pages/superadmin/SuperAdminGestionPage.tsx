import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Globe, EyeOff, Users, FileCheck, Inbox, ArrowRight, Building2, Plus } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { PageHeader, Panel, fieldClass, labelClass } from '../dashboard/operations/shared';
import { typesOf } from '../../lib/catalog';
import { useGeo } from '../../contexts/GeoContext';
import { useAuth } from '../../contexts/AuthContext';
import { adminFetch } from '../../services/admin/adminApi';

interface Row {
  id: string; title: string; city: string; price: number; published: boolean; status: string;
  photos?: string[]; type?: string; types?: string[]; user_id: string; manager_id?: string | null;
  owner?: { full_name: string; phone?: string; verification_status?: string } | null;
}

const STATUS_LABEL: Record<string, string> = { available: 'Disponible', rented: 'Loué', maintenance: 'En travaux' };

function Stat({ icon: Icon, label, value, to, tone = 'brand' }: { icon: React.ComponentType<{ className?: string }>; label: string; value: number | string; to?: string; tone?: 'brand' | 'amber' }) {
  const body = (
    <div className="flex items-center gap-3 rounded-md border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-brand-300">
      <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${tone === 'amber' ? 'bg-amber-50 text-amber-700' : 'bg-brand-50 text-brand-600'}`}><Icon className="h-5 w-5" /></span>
      <div>
        <p className="text-2xl font-bold leading-none text-ink">{value}</p>
        <p className="mt-1 text-[11px] font-medium text-slate-500">{label}</p>
      </div>
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

export function SuperAdminGestionPage({ mode = 'admin' }: { mode?: 'admin' | 'manager' }) {
  const { formatPrice } = useGeo();
  const { profile } = useAuth();
  const isManagerMode = mode === 'manager';
  const base = isManagerMode ? '/gestion' : '/superadmin/gestion';
  const [managers, setManagers] = useState<{ id: string; full_name: string; is_suspended?: boolean }[]>([]);
  const [busyId, setBusyId] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [pilots, setPilots] = useState<Row[]>([]);
  const [rented, setRented] = useState(0);
  const [pendingReq, setPendingReq] = useState(0);
  const [pendingOwners, setPendingOwners] = useState(0);
  const [addId, setAddId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) { setError('Base de données non configurée.'); setLoading(false); return; }
    const cols = 'id, title, city, price, published, status, photos, type, types, user_id, manager_id, management_mode, owner:user_id(full_name, phone, verification_status)';
    let managedQ = supabase.from('properties').select(cols).eq('management_mode', 'managed').order('created_at', { ascending: false });
    if (isManagerMode && profile?.id) managedQ = managedQ.eq('manager_id', profile.id);
    const [managed, pilot, req, owners] = await Promise.all([
      managedQ,
      isManagerMode ? Promise.resolve({ data: [] as any[] }) : supabase.from('properties').select(cols).eq('management_mode', 'pilot').order('created_at', { ascending: false }).limit(200),
      isManagerMode ? Promise.resolve({ count: 0 } as any) : supabase.from('property_management_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('verification_status', 'pending'),
    ]);
    if (managed.error) setError(`${managed.error.message} (la migration 0008 est-elle appliquée ?)`); else setError('');
    const list = (managed.data || []) as unknown as Row[];
    setRows(list);
    setPilots((pilot.data || []) as unknown as Row[]);
    setPendingReq(req.count ?? 0);
    setPendingOwners(owners.count ?? 0);
    if (list.length) {
      const { count } = await supabase.from('contracts').select('id', { count: 'exact', head: true }).eq('status', 'active').in('property_id', list.map((r) => r.id));
      setRented(count ?? 0);
    } else setRented(0);
    setLoading(false);
    if (!isManagerMode) {
      const { data: m } = await supabase.from('profiles').select('id, full_name, is_suspended').eq('role', 'gestionnaire').order('full_name');
      setManagers((m || []) as any);
    }
  }, [isManagerMode, profile?.id]);
  useEffect(() => { load(); }, [load]);

  const assign = async (propertyId: string, managerId: string) => {
    setBusyId(propertyId); setError('');
    try {
      await adminFetch('/api/admin/gestion/assign', { method: 'POST', body: JSON.stringify({ property_id: propertyId, manager_id: managerId || null }) });
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setBusyId(''); }
  };

  const take = async () => {
    const supabase = getSupabase();
    if (!supabase || !addId) return;
    setError('');
    const { error: e } = await supabase.from('properties').update({ management_mode: 'managed' }).eq('id', addId);
    if (e) return setError(e.message);
    setAddId('');
    load();
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Daheemo Gestion"
        description={isManagerMode ? 'Les biens qui vous sont confiés : mise en ligne, locataires, baux et loyers.' : 'Les biens que les propriétaires nous confient, leur attribution aux gestionnaires, et le suivi des propriétaires inscrits.'}
      />
      <div>
        <Link to={`${base}/properties/create`} className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"><Plus className="h-4 w-4" /> Créer un bien pour un propriétaire</Link>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Briefcase} label="Biens confiés" value={rows.length} />
        <Stat icon={Globe} label="En ligne" value={rows.filter((r) => r.published).length} />
        <Stat icon={Building2} label="Avec un bail actif" value={rented} />
        {isManagerMode
          ? <Stat icon={Users} label="Propriétaires à valider" value={pendingOwners} to="/gestion/owners?filter=pending" tone={pendingOwners ? 'amber' : 'brand'} />
          : <Stat icon={Inbox} label="Demandes à traiter" value={pendingReq} to="/superadmin/commissions" tone={pendingReq ? 'amber' : 'brand'} />}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Link to={isManagerMode ? '/gestion/owners?filter=pending' : '/superadmin/users?filter=pending'} className="flex items-center justify-between rounded-md border border-slate-200 bg-white p-4 text-sm shadow-xs hover:border-brand-300">
          <span className="flex items-center gap-2 font-medium text-ink"><Users className="h-4 w-4 text-brand-600" /> Propriétaires inscrits à valider <strong className={pendingOwners ? 'text-amber-700' : 'text-slate-400'}>({pendingOwners})</strong></span>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
        <Link to={isManagerMode ? '/gestion/documents' : '/superadmin/documents'} className="flex items-center justify-between rounded-md border border-slate-200 bg-white p-4 text-sm shadow-xs hover:border-brand-300">
          <span className="flex items-center gap-2 font-medium text-ink"><FileCheck className="h-4 w-4 text-brand-600" /> Documents demandés à l'inscription</span>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>
        {!isManagerMode && (
          <Link to="/superadmin/commissions" className="flex items-center justify-between rounded-md border border-slate-200 bg-white p-4 text-sm shadow-xs hover:border-brand-300">
            <span className="flex items-center gap-2 font-medium text-ink"><Inbox className="h-4 w-4 text-brand-600" /> Demandes de passage et commissions</span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>
        )}
      </div>

      <Panel title={isManagerMode ? 'Mes biens confiés' : 'Biens confiés à Daheemo Gestion'}>
        {loading ? <p className="text-sm text-slate-500">Chargement…</p> : rows.length === 0 ? (
          <p className="text-sm text-slate-600">{isManagerMode ? "Aucun bien ne vous est confié pour le moment. Vous serez notifié dès qu'un bien vous sera attribué, et vous pouvez aussi créer un bien pour un propriétaire avec « Nouveau bien »." : 'Aucun bien confié pour le moment. Les propriétaires en font la demande depuis leur espace ; vous la validez dans « Demandes de passage », ou vous pouvez prendre un bien en gestion ci-dessous.'}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="h-14 w-20 shrink-0 overflow-hidden rounded bg-slate-100">
                  {r.photos?.[0] ? <img src={r.photos[0]} alt="" className="h-full w-full object-cover" /> : <Building2 className="m-4 h-6 w-6 text-slate-300" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{r.title}</p>
                  <p className="truncate text-xs text-slate-500">{typesOf(r).join(' · ')} · {r.city} · {formatPrice(r.price)}/mois</p>
                  <p className="truncate text-xs text-slate-500">Propriétaire : {r.owner?.full_name || '—'}{r.owner?.phone ? ` · ${r.owner.phone}` : ''}</p>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-semibold">
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${r.published ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600'}`}>
                    {r.published ? <Globe className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}{r.published ? 'En ligne' : 'Brouillon'}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">{STATUS_LABEL[r.status] || r.status}</span>
                </div>
                {!isManagerMode && (
                  <select aria-label={`Gestionnaire de ${r.title}`} disabled={busyId === r.id} value={r.manager_id || ''} onChange={(e) => assign(r.id, e.target.value)} className="h-9 max-w-[11rem] rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-800">
                    <option value="">Non attribué</option>
                    {managers.map((m) => <option key={m.id} value={m.id} disabled={m.is_suspended}>{m.full_name}{m.is_suspended ? ' (suspendu)' : ''}</option>)}
                  </select>
                )}
                <Link to={`${base}/${r.id}`} className="inline-flex h-9 items-center rounded-md bg-brand-600 px-4 text-xs font-semibold text-white hover:bg-brand-700">Gérer</Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {!isManagerMode && (
      <Panel title="Prendre un bien en gestion">
        <p className="text-xs text-slate-500">Pour un propriétaire qui vous a confié son bien en dehors de la plateforme : choisissez le bien (déjà créé par le propriétaire), il passera en Daheemo Gestion.</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[16rem] flex-1">
            <label htmlFor="g-take" className={labelClass}>Bien en Daheemo Pilote</label>
            <select id="g-take" className={fieldClass} value={addId} onChange={(e) => setAddId(e.target.value)}>
              <option value="">Choisir un bien…</option>
              {pilots.map((p) => <option key={p.id} value={p.id}>{p.title} — {p.owner?.full_name || 'propriétaire'}</option>)}
            </select>
          </div>
          <button type="button" disabled={!addId} onClick={take} className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
            <Plus className="h-4 w-4" /> Prendre en gestion
          </button>
        </div>
      </Panel>
      )}
    </div>
  );
}
