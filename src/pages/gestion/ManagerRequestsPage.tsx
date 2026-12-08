import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ExternalLink, Inbox, Mail, Phone } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { PageHeader, Panel } from '../dashboard/operations/shared';

interface PropertyRequest {
  id: string;
  message?: string | null;
  created_at: string;
  owner?: { full_name: string; phone?: string; email?: string } | null;
  property?: { id: string; title: string; city: string } | null;
}

interface PublicRequest {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  city?: string | null;
  property_types: string[];
  motivations: string[];
  message?: string | null;
  status: string;
  assigned_manager_id?: string | null;
  created_at: string;
}

const PUBLIC_STATUS: Record<string, string> = {
  contacted: 'À contacter',
  signed: 'Contrat signé',
  declined: 'Refusée',
};

export function ManagerRequestsPage() {
  const [propertyRequests, setPropertyRequests] = useState<PropertyRequest[]>([]);
  const [publicRequests, setPublicRequests] = useState<PublicRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setError('Base de données non configurée.');
      setLoading(false);
      return;
    }

    const [propertyResult, publicResult] = await Promise.all([
      supabase
        .from('property_management_requests')
        .select('id, message, created_at, owner:profiles!property_management_requests_user_id_fkey(full_name, phone, email), property:properties!property_management_requests_property_id_fkey(id, title, city)')
        .eq('direction', 'to_managed')
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      supabase
        .from('management_requests')
        .select('id, full_name, email, phone, city, property_types, motivations, message, status, assigned_manager_id, created_at')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    const loadError = propertyResult.error || publicResult.error;
    if (loadError) setError(loadError.message);
    else setError('');
    setPropertyRequests((propertyResult.data || []) as unknown as PropertyRequest[]);
    setPublicRequests((publicResult.data || []) as PublicRequest[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const accept = async (id: string, kind: 'property' | 'public') => {
    const supabase = getSupabase();
    if (!supabase) return setError('Base de données non configurée.');
    setBusyId(id);
    setError('');
    setNotice('');
    const { error: rpcError } = await supabase.rpc(
      kind === 'property' ? 'accept_property_management_request' : 'accept_public_management_request',
      { p_request_id: id },
    );
    if (rpcError) {
      setError(rpcError.message);
    } else {
      setNotice(kind === 'property'
        ? 'Demande acceptée : le bien a été ajouté à votre portefeuille.'
        : 'Demande acceptée : elle vous est attribuée pour prise de contact.');
      await load();
    }
    setBusyId('');
  };

  const date = (value: string) => new Date(value).toLocaleDateString('fr-FR');

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Demandes de gestion" description="Consultez les demandes des propriétaires et prenez en charge celles que vous pouvez gérer." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</div>}

      <Panel title={`Demandes des propriétaires Daheemo (${propertyRequests.length})`}>
        {loading ? <p className="text-sm text-slate-500">Chargement…</p> : propertyRequests.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-slate-600"><Inbox className="h-4 w-4 text-slate-400" /> Aucune demande de propriétaire en attente.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {propertyRequests.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">
                    {request.property?.title || 'Bien'} · {request.property?.city || 'Ville non précisée'}
                  </p>
                  <p className="text-xs text-slate-600">
                    {request.owner?.full_name || 'Propriétaire'}
                    {request.owner?.phone && <> · <a className="hover:text-brand-700" href={`tel:${request.owner.phone}`}>{request.owner.phone}</a></>}
                    {request.owner?.email && <> · <a className="hover:text-brand-700" href={`mailto:${request.owner.email}`}>{request.owner.email}</a></>}
                  </p>
                  {request.message && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-500">{request.message}</p>}
                  <p className="mt-1 text-[11px] text-slate-400">Reçue le {date(request.created_at)}</p>
                </div>
                {request.property?.id && (
                  <Link to={`/properties/${request.property.id}`} target="_blank" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-brand-700">
                    Voir le bien <ExternalLink className="h-3 w-3" />
                  </Link>
                )}
                <button type="button" disabled={busyId === request.id} onClick={() => accept(request.id, 'property')} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
                  <Check className="h-4 w-4" /> {busyId === request.id ? 'Acceptation…' : 'Accepter et gérer'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={`Demandes publiques « Confier mon bien » (${publicRequests.filter((request) => request.status === 'new').length} à prendre)`}>
        {loading ? <p className="text-sm text-slate-500">Chargement…</p> : publicRequests.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-slate-600"><Inbox className="h-4 w-4 text-slate-400" /> Aucune demande publique en attente.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {publicRequests.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-ink">{request.full_name}{request.city ? ` · ${request.city}` : ''}</p>
                  <p className="flex flex-wrap gap-x-3 text-xs text-slate-600">
                    <a className="inline-flex items-center gap-1 hover:text-brand-700" href={`tel:${request.phone}`}><Phone className="h-3 w-3" />{request.phone}</a>
                    <a className="inline-flex items-center gap-1 hover:text-brand-700" href={`mailto:${request.email}`}><Mail className="h-3 w-3" />{request.email}</a>
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {(request.property_types || []).join(' · ')}
                    {request.motivations?.length ? ` — ${request.motivations.join(', ')}` : ''}
                  </p>
                  {request.message && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-500">{request.message}</p>}
                  <p className="mt-1 text-[11px] text-slate-400">Reçue le {date(request.created_at)}</p>
                </div>
                {request.status === 'new' ? (
                  <button type="button" disabled={busyId === request.id} onClick={() => accept(request.id, 'public')} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-brand-600 px-3 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
                    <Check className="h-4 w-4" /> {busyId === request.id ? 'Acceptation…' : 'Accepter et contacter'}
                  </button>
                ) : <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">{PUBLIC_STATUS[request.status] || 'En cours'}</span>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
