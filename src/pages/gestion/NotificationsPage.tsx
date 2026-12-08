import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { useAuth } from '../../contexts/AuthContext';
import { PageHeader, Panel } from '../dashboard/operations/shared';

interface N { id: string; title: string; body?: string | null; url?: string | null; read_at?: string | null; created_at: string }

/** Notifications internes de l'utilisateur connecté (biens confiés, etc.). */
export function NotificationsPage() {
  const { profile } = useAuth();
  const [items, setItems] = useState<N[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !profile) { setLoading(false); return; }
    const { data } = await supabase.from('notifications').select('*').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(100);
    setItems((data || []) as N[]);
    setLoading(false);
  }, [profile?.id]);
  useEffect(() => { load(); }, [load]);

  const markAll = async () => {
    const supabase = getSupabase();
    if (!supabase || !profile) return;
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', profile.id).is('read_at', null);
    load();
  };
  const markOne = async (id: string) => {
    await getSupabase()?.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
    setItems((l) => l.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
  };

  const unread = items.filter((n) => !n.read_at).length;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Notifications" description="Les biens qui vous sont confiés et les alertes importantes. Activez la cloche en haut pour les recevoir sur votre téléphone." />
      {unread > 0 && (
        <button type="button" onClick={markAll} className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><CheckCheck className="h-4 w-4" /> Tout marquer comme lu</button>
      )}
      <Panel title={unread ? `${unread} non lue${unread > 1 ? 's' : ''}` : 'Toutes lues'}>
        {loading ? <p className="text-sm text-slate-500">Chargement…</p> : items.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-slate-600"><Bell className="h-4 w-4 text-slate-400" /> Aucune notification pour le moment.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((n) => (
              <li key={n.id} className={`py-3 ${n.read_at ? 'opacity-70' : ''}`}>
                <div className="flex items-start gap-3">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? 'bg-slate-300' : 'bg-brand-600'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink">{n.title}</p>
                    {n.body && <p className="text-xs text-slate-600">{n.body}</p>}
                    <p className="mt-0.5 text-[11px] text-slate-400">{new Date(n.created_at).toLocaleString('fr-FR')}</p>
                  </div>
                  {n.url && <Link to={n.url} onClick={() => !n.read_at && markOne(n.id)} className="shrink-0 text-xs font-semibold text-brand-700 hover:underline">Ouvrir</Link>}
                  {!n.read_at && !n.url && <button type="button" onClick={() => markOne(n.id)} className="shrink-0 text-xs font-semibold text-slate-500 hover:underline">Lu</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
