import React, { useCallback, useEffect, useState } from 'react';
import { UserCog, Ban, RotateCcw, KeyRound, Copy, Check } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { adminFetch } from '../../services/admin/adminApi';
import { useAuth } from '../../contexts/AuthContext';
import { PageHeader, Panel, fieldClass, labelClass, dateFr } from '../dashboard/operations/shared';

interface Manager { id: string; full_name: string; email: string; phone?: string; is_suspended?: boolean; created_at?: string; properties: number }

const btn = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';

export function SuperAdminManagersPage() {
  const { adminToggleSuspend } = useAuth();
  const [list, setList] = useState<Manager[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [secret, setSecret] = useState<{ who: string; password: string; emailed: boolean; texted?: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    const [{ data: ms }, { data: props }] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, phone, is_suspended, created_at').eq('role', 'gestionnaire').order('created_at', { ascending: false }),
      supabase.from('properties').select('manager_id').not('manager_id', 'is', null),
    ]);
    const counts = new Map<string, number>();
    (props || []).forEach((p: any) => counts.set(p.manager_id, (counts.get(p.manager_id) || 0) + 1));
    setList(((ms || []) as any[]).map((m) => ({ ...m, properties: counts.get(m.id) || 0 })));
  }, []);
  useEffect(() => { load(); }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(''); setSecret(null);
    try {
      const r = await adminFetch<{ temp_password: string; emailed: boolean; texted: boolean }>('/api/admin/gestionnaires', {
        method: 'POST', body: JSON.stringify({ full_name: name, email, phone }),
      });
      setSecret({ who: name, password: r.temp_password, emailed: r.emailed, texted: r.texted });
      setName(''); setEmail(''); setPhone('');
      await load();
    } catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  };

  const reset = async (m: Manager) => {
    if (!window.confirm(`Générer un nouveau mot de passe temporaire pour ${m.full_name} ?`)) return;
    setError(''); setSecret(null);
    try {
      const r = await adminFetch<{ temp_password: string; emailed: boolean }>(`/api/admin/gestionnaires/${m.id}/reset-password`, { method: 'POST' });
      setSecret({ who: m.full_name, password: r.temp_password, emailed: r.emailed });
    } catch (err: any) { setError(err.message); }
  };

  const toggle = async (m: Manager) => {
    if (!window.confirm(m.is_suspended ? 'Réactiver ce gestionnaire ?' : 'Suspendre ce gestionnaire ? Il ne pourra plus se connecter.')) return;
    const r = await adminToggleSuspend(m.id, !m.is_suspended);
    if (r.error) setError(r.error);
    load();
  };

  const copy = async () => {
    if (!secret) return;
    try { await navigator.clipboard.writeText(secret.password); setCopied(true); window.setTimeout(() => setCopied(false), 2500); } catch { /* copie manuelle */ }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Gestionnaires" description="L'équipe Daheemo Gestion. Un gestionnaire n'a pas les droits du superadmin : il ne voit que les biens qui lui sont confiés." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {secret && (
        <div role="status" className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-semibold">Mot de passe temporaire de {secret.who}</p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded bg-white px-3 py-1.5 text-base font-bold tracking-wide">{secret.password}</code>
            <button type="button" onClick={copy} className={btn}>{copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />} Copier</button>
          </div>
          <p className="text-xs">
            {secret.emailed ? 'Envoyé par e-mail. ' : "E-mail non envoyé (SMTP non configuré dans Intégrations) : transmettez-le vous-même. "}
            {secret.texted ? 'Envoyé aussi par SMS. ' : ''}
            Ce mot de passe n'est affiché qu'une fois.
          </p>
        </div>
      )}

      <Panel title="Créer un gestionnaire">
        <form onSubmit={create} className="grid gap-3 sm:grid-cols-4">
          <div className="sm:col-span-1"><label htmlFor="m-name" className={labelClass}>Nom complet</label><input id="m-name" required className={fieldClass} value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="sm:col-span-1"><label htmlFor="m-email" className={labelClass}>E-mail</label><input id="m-email" type="email" required className={fieldClass} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="sm:col-span-1"><label htmlFor="m-phone" className={labelClass}>Téléphone (SMS)</label><input id="m-phone" className={fieldClass} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="ex. 97 00 00 00" /></div>
          <div className="flex items-end"><button type="submit" disabled={busy} className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"><UserCog className="h-4 w-4" /> {busy ? 'Création…' : 'Créer le compte'}</button></div>
        </form>
        <p className="text-[11px] text-slate-500">Un mot de passe temporaire est généré et envoyé par e-mail (et SMS si Twilio est configuré). Pour attribuer des biens, ouvrez « Biens confiés ».</p>
      </Panel>

      <Panel title={`${list.length} gestionnaire${list.length > 1 ? 's' : ''}`}>
        {list.length === 0 ? <p className="text-sm text-slate-600">Aucun gestionnaire pour le moment.</p> : (
          <ul className="divide-y divide-slate-100">
            {list.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{m.full_name} {m.is_suspended && <span className="ml-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">Suspendu</span>}</p>
                  <p className="truncate text-xs text-slate-500">{m.email}{m.phone ? ` · ${m.phone}` : ''} · créé le {dateFr(m.created_at)}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">{m.properties} bien{m.properties > 1 ? 's' : ''}</span>
                <button type="button" onClick={() => reset(m)} className={btn}><KeyRound className="h-3.5 w-3.5" /> Mot de passe</button>
                <button type="button" onClick={() => toggle(m)} className={btn}>{m.is_suspended ? <><RotateCcw className="h-3.5 w-3.5" /> Réactiver</> : <><Ban className="h-3.5 w-3.5" /> Suspendre</>}</button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
