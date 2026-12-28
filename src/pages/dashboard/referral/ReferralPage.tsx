import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Share2, Users, Coins, Home } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { getSupabase } from '../../../services/supabase/client';
import { PageHeader, Panel, dateFr } from '../operations/shared';
import { fcfa, referralLink, useReferralRates } from '../../../lib/referral';

interface Filleul { owner_id: string; owner_name: string; level: number; joined_at: string; properties_count: number; monthly_rents: number }
interface Reward { id: string; level: number; amount: number; status: 'due' | 'paid'; created_at: string; paid_at?: string | null }

export function ReferralPage() {
  const { profile } = useAuth();
  const rates = useReferralRates();
  const code = profile?.referral_code;
  const link = referralLink(code);
  const [filleuls, setFilleuls] = useState<Filleul[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    (async () => {
      const [f, r] = await Promise.all([
        sb.rpc('my_referral_summary'),
        sb.from('referral_rewards').select('id, level, amount, status, created_at, paid_at').order('created_at', { ascending: false }),
      ]);
      if (f.error || r.error) setError(`${(f.error || r.error)!.message} (la migration 0024 est-elle appliquée ?)`);
      else setError('');
      setFilleuls((f.data || []) as Filleul[]);
      setRewards((r.data || []) as Reward[]);
    })();
  }, []);

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* indisponible */ }
  };
  const message = `Bonjour, je gère mes locations avec Daheemo Piloth (gratuit) : loyers, quittances, relances, baux… Inscrivez-vous avec mon lien : ${link}`;
  const share = () => window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener');

  const direct = filleuls.filter((f) => f.level === 1);
  const paid = rewards.filter((r) => r.status === 'paid').reduce((s, r) => s + Number(r.amount), 0);
  const due = rewards.filter((r) => r.status === 'due').reduce((s, r) => s + Number(r.amount), 0);
  // Gain potentiel : comme dans le simulateur, loyers des biens des filleuls × taux (1ère relocation de chaque bien).
  const potential = filleuls.reduce((s, f) => s + Number(f.monthly_rents) * (f.level === 1 ? rates.level1 : rates.level2) / 100, 0);
  const potentialLeft = Math.max(0, potential - paid - due);

  return (
    <div className="space-y-6">
      <PageHeader title="Mon espace parrainage" description={`Recommandez Piloth à d'autres propriétaires : jusqu'à ${rates.level1} % de la commission à chaque première relocation de leurs biens.`} />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

      <Panel title="Votre lien de parrainage">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="w-full rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700" />
          <button onClick={copy} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-brand-200 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-100">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {copied ? 'Copié' : 'Copier'}
          </button>
        </div>
        <p className="text-xs text-slate-500">Votre code : <strong className="font-mono text-ink">{code || '—'}</strong></p>
        <button onClick={share} disabled={!code} className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-brand-600 px-4 py-3 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
          <Share2 className="h-4 w-4" /> Inviter un propriétaire par WhatsApp
        </button>
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { icon: Users, label: 'Propriétaires parrainés', value: String(direct.length) },
          { icon: Home, label: 'Biens de vos filleuls', value: String(filleuls.reduce((s, f) => s + Number(f.properties_count), 0)) },
          { icon: Coins, label: 'Gains potentiels', value: fcfa(potentialLeft) },
          { icon: Coins, label: 'Gains à recevoir / payés', value: `${fcfa(due)} / ${fcfa(paid)}` },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <s.icon className="h-5 w-5 text-brand-600" />
            <p className="mt-2 text-base font-bold text-ink">{s.value}</p>
            <p className="text-xs text-slate-500">{s.label}</p>
          </div>
        ))}
      </div>

      <Panel title="Vos filleuls">
        {filleuls.length === 0 ? (
          <p className="text-sm text-slate-500">Aucun propriétaire parrainé pour l'instant. Partagez votre lien : dès qu'un propriétaire s'inscrit avec, il apparaît ici.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filleuls.map((f) => (
              <li key={f.owner_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div>
                  <p className="font-semibold text-ink">{f.owner_name} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">{f.level === 1 ? 'Niveau 1' : 'Niveau 2'}</span></p>
                  <p className="text-xs text-slate-500">Inscrit le {dateFr(f.joined_at)} · {f.properties_count} bien(s) · loyers {fcfa(Number(f.monthly_rents))}/mois</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Vos gains">
        {rewards.length === 0 ? (
          <p className="text-sm text-slate-500">Un gain est créé à la première relocation de chaque bien d'un propriétaire parrainé, une fois la commission de location encaissée.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rewards.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-slate-600">{dateFr(r.created_at)} · niveau {r.level}</span>
                <span className="flex items-center gap-2 font-semibold text-ink">{fcfa(Number(r.amount))}
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${r.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{r.status === 'paid' ? 'Payé' : 'À recevoir'}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <p className="text-center text-xs text-slate-500"><Link to="/parrainage" className="underline hover:text-brand-600">Voir les conditions et la FAQ du parrainage</Link></p>
    </div>
  );
}
