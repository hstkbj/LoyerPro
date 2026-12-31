import { EnterAccountButton } from '../../components/superadmin/EnterAccountButton';
import React, { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Ban, RotateCcw, KeyRound, Check, X, Copy } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { adminFetch } from '../../services/admin/adminApi';
import { useAuth } from '../../contexts/AuthContext';
import { PageHeader, Panel, dateFr } from '../dashboard/operations/shared';
import { dialog } from '../../lib/dialog';

interface Agent { id: string; full_name: string; email?: string; phone?: string; agency_name?: string; city?: string; is_suspended?: boolean; verification_status?: string; created_at?: string }
interface Comm { id: string; agent_id: string; label: string; amount: number; status: string; created_at: string }
interface Payout { id: string; agent_id: string; amount: number; phone: string; status: string; created_at: string }

const btn = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const fcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

export function SuperAdminAgentsPage() {
  const { adminToggleSuspend } = useAuth();
  const [tab, setTab] = useState<'agents' | 'commissions' | 'payouts'>('agents');
  const [agents, setAgents] = useState<Agent[]>([]);
  const [comms, setComms] = useState<Comm[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [error, setError] = useState('');
  const [secret, setSecret] = useState<{ who: string; password: string } | null>(null);

  const load = useCallback(async () => {
    const sb = getSupabase(); if (!sb) return;
    const [a, c, p] = await Promise.all([
      sb.from('profiles').select('id, full_name, email, phone, agency_name, city, is_suspended, verification_status, created_at').eq('role', 'agent').order('created_at', { ascending: false }),
      sb.from('agent_commissions').select('*').order('created_at', { ascending: false }),
      sb.from('agent_payout_requests').select('*').order('created_at', { ascending: false }),
    ]);
    const err = a.error || c.error || p.error;
    if (err) setError(err.message);
    setAgents((a.data || []) as Agent[]); setComms((c.data || []) as Comm[]); setPayouts((p.data || []) as Payout[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const name = (id: string) => agents.find((a) => a.id === id)?.full_name || 'Agent';
  const run = async (fn: () => PromiseLike<{ error?: { message: string } | null | string } | void>) => {
    setError('');
    const r: any = await fn();
    const e = r?.error; if (e) setError(typeof e === 'string' ? e : e.message);
    load();
  };
  const sb = () => getSupabase()!;

  const verify = (a: Agent, ok: boolean) => run(() => sb().from('profiles').update({ verification_status: ok ? 'verified' : 'unverified', ...(ok ? { verified_at: new Date().toISOString() } : {}) }).eq('id', a.id));
  const toggle = async (a: Agent) => {
    if (!(await dialog.confirm(a.is_suspended ? 'Réactiver cet agent ?' : 'Suspendre cet agent ?', { danger: true }))) return;
    await run(() => adminToggleSuspend(a.id, !a.is_suspended));
  };
  const reset = async (a: Agent) => {
    if (!(await dialog.confirm(`Générer un nouveau mot de passe pour ${a.full_name} ?`, { danger: true }))) return;
    try { const r = await adminFetch<{ temp_password: string }>(`/api/admin/agents/${a.id}/reset-password`, { method: 'POST' }); setSecret({ who: a.full_name, password: r.temp_password }); }
    catch (e: any) { setError(e.message); }
  };
  const setComm = (c: Comm, status: 'validated' | 'rejected') => run(() => sb().from('agent_commissions').update({ status, validated_at: status === 'validated' ? new Date().toISOString() : null }).eq('id', c.id));
  const setPayout = (p: Payout, status: 'paid' | 'rejected') => run(() => sb().from('agent_payout_requests').update({ status, processed_at: new Date().toISOString() }).eq('id', p.id));

  const tabBtn = (k: typeof tab, label: string, n?: number) => (
    <button type="button" onClick={() => setTab(k)} aria-pressed={tab === k} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === k ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 border border-slate-200'}`}>{label}{n ? ` (${n})` : ''}</button>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Agents immobiliers" description="Vérifiez les agents (badge), validez leurs commissions et payez leurs retraits Mobile Money." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {secret && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-semibold">Mot de passe temporaire de {secret.who}</p>
          <div className="mt-2 flex items-center gap-2"><code className="rounded bg-white px-3 py-1.5 font-bold">{secret.password}</code>
            <button className={btn} onClick={() => navigator.clipboard?.writeText(secret.password)}><Copy className="h-3.5 w-3.5" /> Copier</button></div>
          <p className="mt-1 text-xs">Transmettez-le à l'agent (WhatsApp). Il n'est affiché qu'une fois.</p>
        </div>
      )}
      <div className="flex gap-2">
        {tabBtn('agents', 'Agents', agents.length)}
        {tabBtn('commissions', 'Commissions', comms.filter((c) => c.status === 'pending').length)}
        {tabBtn('payouts', 'Retraits', payouts.filter((p) => p.status === 'pending').length)}
      </div>

      {tab === 'agents' && (
        <Panel title={`${agents.length} agent${agents.length > 1 ? 's' : ''}`}>
          {agents.length === 0 ? <p className="text-sm text-slate-600">Aucun agent inscrit.</p> : (
            <ul className="divide-y divide-slate-100">
              {agents.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{a.full_name}
                      {a.verification_status === 'verified' && <span className="ml-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Vérifié</span>}
                      {a.verification_status === 'pending' && <span className="ml-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">Pièce à vérifier</span>}
                      {a.is_suspended && <span className="ml-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">Suspendu</span>}</p>
                    <p className="truncate text-xs text-slate-500">{a.phone} · {a.agency_name || 'Indépendant'} · {a.city} · {dateFr(a.created_at)}</p>
                  </div>
                  {a.verification_status === 'verified'
                    ? <button className={btn} onClick={() => verify(a, false)}>Retirer le badge</button>
                    : <button className={btn} onClick={() => verify(a, true)}><BadgeCheck className="h-3.5 w-3.5 text-emerald-600" /> Vérifier</button>}
                  <EnterAccountButton userId={a.id} name={a.full_name} />
                  <button className={btn} onClick={() => reset(a)}><KeyRound className="h-3.5 w-3.5" /> Mot de passe</button>
                  <button className={btn} onClick={() => toggle(a)}>{a.is_suspended ? <><RotateCcw className="h-3.5 w-3.5" /> Réactiver</> : <><Ban className="h-3.5 w-3.5" /> Suspendre</>}</button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tab === 'commissions' && (
        <Panel title="Commissions déclarées">
          {comms.length === 0 ? <p className="text-sm text-slate-600">Aucune déclaration.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {comms.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1"><p className="truncate font-medium text-ink">{c.label}</p><p className="text-xs text-slate-500">{name(c.agent_id)} · {dateFr(c.created_at)}</p></div>
                  <span className="font-semibold">{fcfa(c.amount)}</span>
                  {c.status === 'pending' ? (<>
                    <button className={btn} onClick={() => setComm(c, 'validated')}><Check className="h-3.5 w-3.5 text-emerald-600" /> Valider</button>
                    <button className={btn} onClick={() => setComm(c, 'rejected')}><X className="h-3.5 w-3.5 text-rose-600" /> Refuser</button>
                  </>) : <span className="text-xs text-slate-500">{c.status === 'validated' ? 'Validée' : 'Refusée'}</span>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {tab === 'payouts' && (
        <Panel title="Demandes de retrait">
          {payouts.length === 0 ? <p className="text-sm text-slate-600">Aucune demande.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {payouts.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1"><p className="truncate font-medium text-ink">{name(p.agent_id)} · Mobile Money {p.phone}</p><p className="text-xs text-slate-500">{dateFr(p.created_at)}</p></div>
                  <span className="font-semibold">{fcfa(p.amount)}</span>
                  {p.status === 'pending' ? (<>
                    <button className={btn} onClick={() => setPayout(p, 'paid')}><Check className="h-3.5 w-3.5 text-emerald-600" /> Marquer payé</button>
                    <button className={btn} onClick={() => setPayout(p, 'rejected')}><X className="h-3.5 w-3.5 text-rose-600" /> Refuser</button>
                  </>) : <span className="text-xs text-slate-500">{p.status === 'paid' ? 'Payé' : 'Refusé'}</span>}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}
    </div>
  );
}
