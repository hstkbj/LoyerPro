import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { EnterAccountButton } from '../../components/superadmin/EnterAccountButton';
import { PageHeader, dateFr } from '../dashboard/operations/shared';

type Acc = { id: string; full_name: string; email?: string; phone?: string; role: string; agency_name?: string; city?: string; is_suspended?: boolean; created_at?: string };
const ROLES: Record<string, string> = { all: 'Tous', owner: 'Propriétaires', agency: 'Agences', gestionnaire: 'Gestionnaires', agent: 'Agents', tenant: 'Locataires' };
const LABEL: Record<string, string> = { owner: 'Propriétaire', agency: 'Agence', gestionnaire: 'Gestionnaire', agent: 'Agent', tenant: 'Locataire', superadmin: 'Super admin' };

/** Tous les comptes, par type : « Entrer » ouvre l'espace complet de la personne (menu, données, fonctionnalités). */
export function SuperAdminAccountsPage() {
  const [rows, setRows] = useState<Acc[]>([]);
  const [role, setRole] = useState('all');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getSupabase()?.from('profiles').select('id, full_name, email, phone, role, agency_name, city, is_suspended, created_at').neq('role', 'superadmin').order('created_at', { ascending: false }).limit(5000)
      .then(({ data, error: e }) => { if (e) setError(e.message); setRows((data || []) as Acc[]); setLoading(false); });
  }, []);

  const counts = useMemo(() => { const c: Record<string, number> = { all: rows.length }; for (const r of rows) c[r.role] = (c[r.role] || 0) + 1; return c; }, [rows]);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => (role === 'all' || r.role === role) && (!t || [r.full_name, r.email, r.phone, r.agency_name, r.city].some((v) => (v || '').toLowerCase().includes(t)))).slice(0, 300);
  }, [rows, role, q]);

  return (
    <div className="space-y-5">
      <PageHeader title="Comptes" description="Entrez dans n’importe quel compte pour tester ses fonctionnalités exactement comme la personne : son menu, ses données, ses pages. Le bandeau orange permet de quitter." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {Object.entries(ROLES).map(([k, l]) => (
            <button key={k} onClick={() => setRole(k)} className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${role === k ? 'bg-brand-600 text-white' : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>{l} ({counts[k] || 0})</button>))}
        </div>
        <div className="relative sm:ml-auto sm:w-72"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom, e-mail, téléphone, ville…" className="h-10 w-full rounded-full border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-brand-500" /></div>
      </div>
      {loading ? <div className="h-48 animate-pulse rounded-xl bg-slate-100" /> : list.length === 0 ? <p className="text-sm text-slate-500">Aucun compte.</p> : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="bg-slate-50 text-slate-600"><tr><th className="px-4 py-3">Nom</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Inscrit le</th><th className="px-4 py-3 text-right">Action</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{list.map((r) => (
              <tr key={r.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-semibold text-slate-900">{r.full_name || 'Sans nom'}{r.agency_name && <span className="block text-[11px] font-normal text-slate-500">{r.agency_name}</span>}{r.is_suspended && <span className="ml-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-white">Suspendu</span>}</td>
                <td className="px-4 py-3"><span className="rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700">{LABEL[r.role] || r.role}</span></td>
                <td className="px-4 py-3 text-slate-700">{r.email}<span className="block text-[11px] text-slate-500">{r.phone}{r.city ? ` · ${r.city}` : ''}</span></td>
                <td className="px-4 py-3 text-slate-500">{r.created_at ? dateFr(r.created_at) : '—'}</td>
                <td className="px-4 py-3 text-right"><EnterAccountButton userId={r.id} name={r.full_name || r.email || 'ce compte'} /></td>
              </tr>))}</tbody>
          </table>
        </div>)}
    </div>
  );
}
