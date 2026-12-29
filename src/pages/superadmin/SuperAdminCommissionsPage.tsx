import React, { useEffect, useState } from 'react';
import { getSupabase } from '../../services/supabase/client';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { useGeo } from '../../contexts/GeoContext';

interface ContractRow {
  id: string;
  rent_amount: number;
  start_date: string;
  commission_rate: number;
  commission_amount: number;
  commission_status: 'none' | 'due' | 'paid' | 'waived';
  owner?: { full_name: string } | null;
  tenant?: { full_name: string } | null;
  property?: { title: string } | null;
}
interface PmRequest {
  id: string;
  property_id: string;
  direction: 'to_managed' | 'to_pilot';
  message?: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  owner?: { full_name: string } | null;
  property?: { title: string } | null;
}

const STATUS = { none: 'Aucune', due: 'À payer', paid: 'Payée', waived: 'Offerte' } as const;

export function SuperAdminCommissionsPage() {
  const { formatPrice } = useGeo();
  const [rate, setRate] = useState('0');
  const [months, setMonths] = useState('1');
  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [requests, setRequests] = useState<PmRequest[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    const supabase = getSupabase();
    if (!supabase) return setError('Base de données non configurée.');
    const [s, c, r] = await Promise.all([
      supabase.from('platform_settings').select('value').eq('key', 'commission').maybeSingle(),
      supabase.from('contracts').select('id, rent_amount, start_date, commission_rate, commission_amount, commission_status, owner:profiles!contracts_user_id_fkey(full_name), tenant:tenants(full_name), property:properties(title)').order('created_at', { ascending: false }).limit(300),
      supabase.from('property_management_requests').select('id, property_id, direction, message, status, created_at, owner:profiles!property_management_requests_user_id_fkey(full_name), property:properties(title)').order('created_at', { ascending: false }).limit(200),
    ]);
    if (s.error || c.error || r.error) setError(`${(s.error || c.error || r.error)!.message} (la migration 0008 est-elle appliquée ?)`);
    else setError('');
    const v = (s.data as any)?.value;
    if (v) { setRate(String(v.rate_percent ?? 0)); setMonths(String(v.months ?? 1)); }
    setContracts((c.data || []) as any);
    setRequests((r.data || []) as any);
  };
  useEffect(() => { load(); }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const rate_percent = Number(rate), m = Number(months);
    if (!isFinite(rate_percent) || rate_percent < 0 || rate_percent > 100 || !isFinite(m) || m < 0) return setError('Taux (0 à 100) ou nombre de mois invalide.');
    const { error: err } = await getSupabase()!.from('platform_settings').upsert({ key: 'commission', value: { rate_percent, months: m }, updated_at: new Date().toISOString() });
    if (err) return setError(err.message);
    setError(''); setNotice('Taux enregistré. Il s\'applique aux contrats créés à partir de maintenant.');
  };

  const setCommission = async (id: string, status: ContractRow['commission_status']) => {
    const { error: err } = await getSupabase()!.from('contracts').update({ commission_status: status, commission_paid_at: status === 'paid' ? new Date().toISOString() : null }).eq('id', id);
    if (err) setError(err.message); else load();
  };

  const decide = async (r: PmRequest, approve: boolean) => {
    const supabase = getSupabase()!;
    if (approve) {
      const { error: pe } = await supabase.from('properties').update({ management_mode: r.direction === 'to_managed' ? 'managed' : 'pilot' }).eq('id', r.property_id);
      if (pe) return setError(pe.message);
    }
    const { error: re } = await supabase.from('property_management_requests').update({ status: approve ? 'approved' : 'rejected', decided_at: new Date().toISOString() }).eq('id', r.id);
    if (re) setError(re.message); else load();
  };

  const due = contracts.filter((c) => c.commission_status === 'due').reduce((a, c) => a + Number(c.commission_amount), 0);
  const paid = contracts.filter((c) => c.commission_status === 'paid').reduce((a, c) => a + Number(c.commission_amount), 0);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Commissions & Daheemo Mandah</h1>
        <p className="text-xs text-slate-500">Taux appliqué aux nouveaux contrats, suivi des commissions et demandes de passage en Gestion.</p>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</div>}

      <form onSubmit={saveSettings} className="space-y-3 rounded-md border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Commission sur chaque nouveau contrat</h2>
        <p className="text-xs text-slate-500">Montant = loyer × nombre de mois × taux. Le taux est figé sur chaque contrat à sa création ; tant qu'il est à 0, aucune commission n'est due.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <Input label="Taux (%)" type="number" min="0" max="100" step="0.1" value={rate} onChange={(e) => setRate(e.target.value)} />
          <Input label="Base (mois de loyer)" type="number" min="0" step="0.5" value={months} onChange={(e) => setMonths(e.target.value)} />
          <div className="flex items-end"><Button type="submit">Enregistrer</Button></div>
        </div>
      </form>

      <section aria-labelledby="t-pm" className="space-y-3">
        <h2 id="t-pm" className="text-sm font-semibold text-slate-900">Demandes Piloth ↔ Mandah ({requests.filter((r) => r.status === 'pending').length} en attente)</h2>
        {requests.length === 0 ? <p className="text-xs text-slate-500">Aucune demande.</p> : (
          <ul className="space-y-2">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white p-3 text-xs shadow-xs">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{r.property?.title ?? 'Bien'} <span className="font-normal text-slate-500">· {r.owner?.full_name}</span></p>
                  <p className="text-slate-500">{r.direction === 'to_managed' ? 'Passer en Daheemo Mandah' : 'Revenir à Daheemo Piloth'} · {new Date(r.created_at).toLocaleDateString('fr-FR')}{r.message ? ` · ${r.message}` : ''}</p>
                </div>
                {r.status === 'pending' ? (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => decide(r, true)}>Accepter</Button>
                    <Button size="sm" variant="outline" onClick={() => decide(r, false)}>Refuser</Button>
                  </div>
                ) : <Badge variant={r.status === 'approved' ? 'success' : 'danger'}>{r.status === 'approved' ? 'Acceptée' : 'Refusée'}</Badge>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="t-com" className="space-y-3">
        <h2 id="t-com" className="text-sm font-semibold text-slate-900">Commissions par contrat · à payer : {formatPrice(due)} · payées : {formatPrice(paid)}</h2>
        <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
          <table className="min-w-[680px] w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500"><tr><th className="p-2">Contrat</th><th className="p-2">Propriétaire</th><th className="p-2">Loyer</th><th className="p-2">Taux</th><th className="p-2">Commission</th><th className="p-2">Statut</th></tr></thead>
            <tbody>
              {contracts.map((c) => (
                <tr key={c.id} className="border-t border-slate-100">
                  <td className="p-2">{c.property?.title ?? '-'}<br /><span className="text-slate-500">{c.tenant?.full_name} · {new Date(c.start_date).toLocaleDateString('fr-FR')}</span></td>
                  <td className="p-2">{c.owner?.full_name ?? '-'}</td>
                  <td className="p-2">{formatPrice(Number(c.rent_amount))}</td>
                  <td className="p-2">{c.commission_rate} %</td>
                  <td className="p-2 font-semibold">{formatPrice(Number(c.commission_amount))}</td>
                  <td className="p-2">
                    <select aria-label="Statut de la commission" value={c.commission_status} onChange={(e) => setCommission(c.id, e.target.value as ContractRow['commission_status'])} className="h-7 rounded border border-slate-300 bg-white px-1">
                      {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                </tr>
              ))}
              {contracts.length === 0 && <tr><td colSpan={6} className="p-3 text-slate-500">Aucun contrat.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
