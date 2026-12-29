import React, { useEffect, useState } from 'react';
import { getSupabase } from '../../services/supabase/client';
import type { ManagementRequest, Referral } from '../../types';
import { Badge } from '../../components/ui/Badge';

const STATUS: Record<ManagementRequest['status'], string> = { new: 'Nouvelle', contacted: 'Contactée', signed: 'Signée', declined: 'Refusée' };

export function SuperAdminLeadsPage() {
  const [requests, setRequests] = useState<ManagementRequest[]>([]);
  const [referrals, setReferrals] = useState<(Referral & { referrer?: { full_name: string; email: string } })[]>([]);
  const [error, setError] = useState('');

  const load = async () => {
    const supabase = getSupabase();
    if (!supabase) return setError('Base de données non configurée.');
    const [r, f] = await Promise.all([
      supabase.from('management_requests').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('referrals').select('*, referrer:profiles!referrals_referrer_id_fkey(full_name, email)').order('created_at', { ascending: false }).limit(200),
    ]);
    if (r.error) setError(`${r.error.message} (la migration 0007 est-elle appliquée ?)`);
    else setRequests((r.data || []) as ManagementRequest[]);
    if (!f.error) setReferrals((f.data || []) as any);
  };
  useEffect(() => { load(); }, []);

  const setStatus = async (id: string, status: ManagementRequest['status']) => {
    await getSupabase()?.from('management_requests').update({ status }).eq('id', id);
    load();
  };
  const setReferralStatus = async (id: string, status: Referral['status']) => {
    await getSupabase()?.from('referrals').update({ status }).eq('id', id);
    load();
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Demandes de gestion & parrainage</h1>
        <p className="text-xs text-slate-500">Formulaire « Confier mon bien » et suivi des codes de parrainage.</p>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

      <section aria-labelledby="t-req" className="space-y-3">
        <h2 id="t-req" className="text-sm font-semibold text-slate-900">Demandes ({requests.length})</h2>
        {requests.length === 0 ? <p className="text-xs text-slate-500">Aucune demande pour le moment.</p> : (
          <ul className="space-y-3">
            {requests.map((q) => (
              <li key={q.id} className="rounded-md border border-slate-200 bg-white p-4 text-xs shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{q.full_name} <Badge variant="info">{STATUS[q.status]}</Badge></p>
                    <p className="text-slate-500">
                      <a href={`tel:${q.phone}`} className="hover:underline">{q.phone}</a> · <a href={`mailto:${q.email}`} className="hover:underline">{q.email}</a>{q.city ? ` · ${q.city}` : ''} · {new Date(q.created_at).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <select aria-label="Statut" value={q.status} onChange={(e) => setStatus(q.id, e.target.value as ManagementRequest['status'])} className="h-8 rounded-lg border border-slate-300 bg-white px-2">
                    {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
                <p className="mt-2 text-slate-700">Biens : {q.property_types.join(', ')}{q.occupancy ? ` · ${q.occupancy}` : ''}{q.referral_code ? ` · parrain : ${q.referral_code}` : ''}</p>
                {q.message && <p className="mt-1 text-slate-500">{q.message}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="t-ref" className="space-y-3">
        <h2 id="t-ref" className="text-sm font-semibold text-slate-900">Parrainages ({referrals.length})</h2>
        {referrals.length === 0 ? <p className="text-xs text-slate-500">Aucun parrainage enregistré.</p> : (
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
            <table className="min-w-[680px] w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500"><tr><th className="p-2">Date</th><th className="p-2">Parrain</th><th className="p-2">Code</th><th className="p-2">Origine</th><th className="p-2">Statut</th></tr></thead>
              <tbody>
                {referrals.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="p-2">{new Date(r.created_at).toLocaleDateString('fr-FR')}</td>
                    <td className="p-2">{r.referrer?.full_name || r.referrer_id}</td>
                    <td className="p-2 font-mono">{r.code}</td>
                    <td className="p-2">{r.source === 'signup' ? 'Inscription' : 'Confier mon bien'}</td>
                    <td className="p-2">
                      <select aria-label="Statut du parrainage" value={r.status} onChange={(e) => setReferralStatus(r.id, e.target.value as Referral['status'])} className="h-7 rounded border border-slate-300 bg-white px-1">
                        <option value="pending">En attente</option><option value="converted">Converti</option><option value="rejected">Rejeté</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
