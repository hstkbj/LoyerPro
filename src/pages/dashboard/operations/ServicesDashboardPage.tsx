import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Check } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { PageHeader, Panel, useMyProperties } from './shared';
import { getSupabase } from '../../../services/supabase/client';

export function ServicesDashboardPage() {
  const { profile } = useAuth();
  const code = profile?.referral_code;
  const [count, setCount] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const { properties } = useMyProperties();
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    supabase.from('property_management_requests').select('property_id').eq('status', 'pending').then(({ data, error }) => {
      if (!error) setPending(Object.fromEntries((data || []).map((r: any) => [r.property_id, true])));
    });
  }, []);

  const requestChange = async (propertyId: string, direction: 'to_managed' | 'to_pilot') => {
    setErr(''); setMsg('');
    const supabase = getSupabase();
    if (!supabase || !profile) return setErr('Disponible une fois connecté à la base de données.');
    const { error } = await supabase.from('property_management_requests').insert({ user_id: profile.id, property_id: propertyId, direction });
    if (error) return setErr(error.code === '23505' ? 'Une demande est déjà en cours pour ce bien.' : `${error.message} (la migration 0008 est-elle appliquée ?)`);
    setPending((p) => ({ ...p, [propertyId]: true }));
    setMsg("Demande envoyée. L'équipe Daheemo vous répond rapidement.");
  };
  const link = code ? `${window.location.origin}/register?ref=${code}` : '';

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase || !code) return;
    supabase.from('referrals').select('id', { count: 'exact', head: true }).then(({ count: c, error }) => {
      if (!error) setCount(c ?? 0);
    });
  }, [code]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* presse-papiers indisponible */
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Services" description="Déléguez la gestion de vos biens à Daheemo et parrainez d'autres propriétaires." />
      <Panel title="Daheemo Mandah">
        <p className="text-sm text-slate-700">
          Location rapide, recouvrement, administratif, protection juridique, entretien et accompagnement, pour 5,9 % HT des loyers encaissés.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to="/confier-mon-bien"><Button>Confier mon bien</Button></Link>
          <Link to="/services"><Button variant="outline">Voir l'offre et simuler</Button></Link>
        </div>
      </Panel>
      <Panel title="Mes biens : Piloth ou Mandah">
        <p className="text-xs text-slate-500">Avec Piloth, vous gérez vous-même votre bien. Avec Mandah, vous confiez sa gestion à Daheemo (5,9 % HT des loyers encaissés). Le passage est validé par l'équipe Daheemo.</p>
        {err && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700">{err}</div>}
        {msg && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-800">{msg}</div>}
        {properties.length === 0 ? <p className="text-xs text-slate-500">Aucun bien pour le moment.</p> : (
          <ul className="divide-y divide-slate-100">
            {properties.map((p) => {
              const managed = p.management_mode === 'managed';
              return (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                  <span className="font-medium text-slate-900">{p.title}</span>
                  <span className="flex items-center gap-3">
                    <Badge variant={managed ? 'success' : 'default'}>{managed ? 'Daheemo Mandah' : 'Daheemo Piloth'}</Badge>
                    {pending[p.id] ? (
                      <span className="text-xs text-slate-500">Demande en cours</span>
                    ) : (
                      <Button size="sm" variant="outline" onClick={() => requestChange(p.id, managed ? 'to_pilot' : 'to_managed')}>
                        {managed ? 'Revenir à Piloth' : 'Passer à Mandah'}
                      </Button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Panel title="Parrainage">
        {code ? (
          <>
            <p className="text-sm text-slate-700">Partagez votre code : vos filleuls le saisissent à l'inscription ou dans « Confier mon bien ».</p>
            <div className="flex flex-wrap items-center gap-3">
              <code className="rounded bg-slate-100 px-3 py-2 text-sm font-bold tracking-widest text-ink">{code}</code>
              <Button variant="outline" size="sm" onClick={copy}>
                {copied ? <Check className="mr-1.5 h-4 w-4" /> : <Copy className="mr-1.5 h-4 w-4" />}
                {copied ? 'Lien copié' : "Copier le lien d'inscription"}
              </Button>
            </div>
            {count !== null && <p className="text-xs text-slate-500">Parrainages enregistrés : <strong>{count}</strong></p>}
          </>
        ) : (
          <p className="text-sm text-slate-500">Votre code de parrainage sera disponible une fois la mise à jour de la base appliquée.</p>
        )}
      </Panel>
    </div>
  );
}
