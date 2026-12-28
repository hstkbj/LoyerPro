import React, { useEffect, useState } from 'react';
import { getSupabase } from '../../services/supabase/client';
import { PageHeader, Panel, dateFr } from '../dashboard/operations/shared';
import { fcfa } from '../../lib/referral';
import { dialog } from '../../lib/dialog';

interface RewardRow { id: string; level: number; amount: number; rate_percent: number; base_amount: number; status: 'due' | 'paid'; created_at: string; referrer?: { full_name: string; phone: string } | null; owner?: { full_name: string } | null; property?: { title: string } | null }
interface ReferralRow { id: string; created_at: string; referrer?: { full_name: string } | null; referred?: { full_name: string } | null }

const input = 'w-28 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500';

/** Réglage des taux de parrainage + suivi des parrainages et des gains à payer (gestionnaire / superadmin). */
export function ReferralAdminPage() {
  const [l1, setL1] = useState('40');
  const [l2, setL2] = useState('20');
  const [rewards, setRewards] = useState<RewardRow[]>([]);
  const [referrals, setReferrals] = useState<ReferralRow[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const sb = getSupabase();
    if (!sb) return setError('Base de données non configurée.');
    const [s, r, f] = await Promise.all([
      sb.from('platform_settings').select('value').eq('key', 'referral').maybeSingle(),
      sb.from('referral_rewards').select('id, level, amount, rate_percent, base_amount, status, created_at, referrer:profiles!referral_rewards_referrer_id_fkey(full_name, phone), owner:profiles!referral_rewards_referred_owner_id_fkey(full_name), property:properties(title)').order('created_at', { ascending: false }).limit(300),
      sb.from('referrals').select('id, created_at, referrer:profiles!referrals_referrer_id_fkey(full_name), referred:profiles!referrals_referred_user_id_fkey(full_name)').order('created_at', { ascending: false }).limit(300),
    ]);
    const e = s.error || r.error || f.error;
    setError(e ? `${e.message} (la migration 0024 est-elle appliquée ?)` : '');
    const v = (s.data as any)?.value;
    if (v) { setL1(String(v.level1_percent ?? 40)); setL2(String(v.level2_percent ?? 20)); }
    setRewards((r.data || []) as any);
    setReferrals((f.data || []) as any);
  };
  useEffect(() => { load(); }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const a = Number(l1), b = Number(l2);
    if (!(a >= 0 && a <= 100 && b >= 0 && b <= 100)) { await dialog.alert('Les taux doivent être compris entre 0 et 100.'); return; }
    const sb = getSupabase();
    if (!sb) return;
    setSaving(true);
    const { error: err } = await sb.from('platform_settings').upsert({ key: 'referral', value: { level1_percent: a, level2_percent: b }, updated_at: new Date().toISOString() });
    setSaving(false);
    if (err) { await dialog.alert(err.message); return; }
    await dialog.alert('Taux enregistrés. Ils s\'appliquent aux prochains gains créés.');
  };

  const markPaid = async (id: string) => {
    if (!(await dialog.confirm('Confirmer que ce gain a été payé au parrain ?'))) return;
    const sb = getSupabase();
    if (!sb) return;
    const { error: err } = await sb.from('referral_rewards').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', id);
    if (err) { await dialog.alert(err.message); return; }
    load();
  };

  const due = rewards.filter((r) => r.status === 'due').reduce((s, r) => s + Number(r.amount), 0);

  return (
    <div className="space-y-6">
      <PageHeader title="Parrainage Piloth" description="Taux de commission des parrains, parrainages en cours et gains à payer." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

      <form onSubmit={save}>
        <Panel title="Taux de parrainage">
          <p className="text-xs text-slate-500">Part de la commission de location versée au parrain. Le gain est créé quand la commission du contrat est marquée « payée », une seule fois par bien.</p>
          <div className="flex flex-wrap items-end gap-4">
            <div><label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Niveau 1 : parrain direct (%)</label><input className={input} inputMode="decimal" value={l1} onChange={(e) => setL1(e.target.value)} /></div>
            <div><label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500">Niveau 2 : parrain du parrain (%)</label><input className={input} inputMode="decimal" value={l2} onChange={(e) => setL2(e.target.value)} /></div>
            <button type="submit" disabled={saving} className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </Panel>
      </form>

      <Panel title={`Gains de parrainage · à payer : ${fcfa(due)}`}>
        {rewards.length === 0 ? <p className="text-sm text-slate-500">Aucun gain pour l'instant.</p> : (
          <ul className="divide-y divide-slate-100">
            {rewards.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div>
                  <p className="font-semibold text-ink">{r.referrer?.full_name || 'Parrain'} <span className="text-xs font-normal text-slate-500">{r.referrer?.phone}</span> <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">Niveau {r.level}</span></p>
                  <p className="text-xs text-slate-500">{r.owner?.full_name} · {r.property?.title} · {fcfa(Number(r.base_amount))} × {r.rate_percent} % · {dateFr(r.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-ink">{fcfa(Number(r.amount))}</span>
                  {r.status === 'paid'
                    ? <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Payé</span>
                    : <button onClick={() => markPaid(r.id)} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Marquer payé</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={`Parrainages (${referrals.length})`}>
        {referrals.length === 0 ? <p className="text-sm text-slate-500">Aucun parrainage pour l'instant.</p> : (
          <ul className="divide-y divide-slate-100">
            {referrals.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm text-slate-600">
                <span><strong className="text-ink">{r.referrer?.full_name || '—'}</strong> a parrainé <strong className="text-ink">{r.referred?.full_name || '—'}</strong></span>
                <span className="text-xs text-slate-400">{dateFr(r.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
