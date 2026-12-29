import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { dossierService } from '../../../services/dossier/dossierService';
import { getSupabase } from '../../../services/supabase/client';
import { PageHeader, Panel, dateFr } from '../operations/shared';
import { dialog } from '../../../lib/dialog';

export function DelegationsPage() {
  const [mine, setMine] = useState<any[]>([]);
  const [shared, setShared] = useState<any[]>([]);
  const [props, setProps] = useState<Record<string, any[]>>({});
  const [ident, setIdent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [m, s] = await Promise.all([dossierService.delegates(), dossierService.delegations()]);
      setMine(m); setShared(s); setError('');
      const sb = getSupabase();
      if (sb && s.length) {
        const { data } = await sb.from('properties').select('id, title, dh_code, city, user_id').in('user_id', s.map((x) => x.owner_id));
        const by: Record<string, any[]> = {};
        for (const p of (data || []) as any[]) (by[p.user_id] ||= []).push(p);
        setProps(by);
      }
    } catch (e: any) { setError(`${e.message} (la migration 0026 est-elle appliquée ?)`); }
  };
  useEffect(() => { load(); }, []);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ident.trim()) return;
    setBusy(true);
    try { await dossierService.addDelegate(ident); setIdent(''); await load(); }
    catch (err: any) { await dialog.alert(err.message); }
    finally { setBusy(false); }
  };
  const revoke = async (id: string) => {
    if (!(await dialog.confirm('Retirer l’accès de cette personne ? Elle ne verra plus vos données.'))) return;
    try { await dossierService.revokeDelegate(id); await load(); } catch (err: any) { await dialog.alert(err.message); }
  };

  return (
    <div className="space-y-5">
      <PageHeader title="Personnes déléguées" description="Donnez un accès en lecture seule à un proche, un comptable ou un gérant. Il voit vos biens, locataires et paiements, mais ne peut rien modifier." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      <Panel title="Ajouter une personne">
        <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
          <input value={ident} onChange={(e) => setIdent(e.target.value)} placeholder="E-mail ou téléphone de son compte Daheemo" className="h-10 flex-1 rounded-md border border-slate-200 px-3 text-sm outline-none focus:border-brand-500" />
          <button disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"><UserPlus className="h-4 w-4" /> {busy ? '…' : 'Donner l’accès'}</button>
        </form>
        <p className="mt-2 text-[11px] text-slate-400">La personne doit déjà avoir un compte Daheemo. Chaque consultation passe par ses propres identifiants.</p>
      </Panel>
      <Panel title="Qui a accès à mes données">
        {mine.length === 0 ? <p className="text-sm text-slate-500">Personne pour le moment.</p> : (
          <ul className="divide-y divide-slate-100">{mine.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div><p className="font-semibold text-ink">{d.full_name}</p><p className="text-xs text-slate-500">{d.email} · {d.phone} · depuis le {dateFr(d.created_at)}{d.revoked_at ? ` · retiré le ${dateFr(d.revoked_at)}` : ''}</p></div>
              {d.revoked_at ? <span className="text-xs text-slate-400">Accès retiré</span> : <button onClick={() => revoke(d.id)} className="rounded-md border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50">Retirer l’accès</button>}
            </li>))}</ul>
        )}
      </Panel>
      <Panel title="Espaces partagés avec moi">
        {shared.length === 0 ? <p className="text-sm text-slate-500">Aucun propriétaire ne vous a délégué son espace.</p> : shared.map((s) => (
          <div key={s.id} className="mb-3">
            <p className="text-sm font-semibold text-ink">{s.full_name} <span className="text-xs font-normal text-slate-500">(lecture seule)</span></p>
            <ul className="mt-1 divide-y divide-slate-100">{(props[s.owner_id] || []).map((p) => <li key={p.id}><Link className="flex justify-between py-2 text-sm hover:text-brand-700" to={`/dashboard/properties/${p.id}`}><span>{p.title}</span><span className="text-xs text-slate-500">#{p.dh_code} · {p.city}</span></Link></li>)}
              {!(props[s.owner_id] || []).length && <li className="py-2 text-xs text-slate-500">Aucun bien visible.</li>}</ul>
          </div>))}
      </Panel>
    </div>
  );
}
