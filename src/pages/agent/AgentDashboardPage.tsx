import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, CalendarCheck, CalendarClock, Coins, Eye, Pause, Pencil, Phone, Play, Plus, Trash2, MessageCircle, Wallet, Megaphone } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { propertyService } from '../../services/properties/propertyService';
import { visitService } from '../../services/visits/visitService';
import { agentService, type AgentCommission, type AgentPayout } from '../../services/agents/agentService';
import { Panel, fieldClass, labelClass, dateFr } from '../dashboard/operations/shared';
import type { Property, VisitRequest } from '../../types';
import { dialog } from '../../lib/dialog';

const fcfa = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
const waLink = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
const COMM_LABEL = { pending: ['En attente', 'bg-amber-50 text-amber-700'], validated: ['Validée', 'bg-emerald-50 text-emerald-700'], rejected: ['Refusée', 'bg-rose-50 text-rose-700'] } as const;
const PAYOUT_LABEL = { pending: ['En cours', 'bg-amber-50 text-amber-700'], paid: ['Payé', 'bg-emerald-50 text-emerald-700'], rejected: ['Refusé', 'bg-rose-50 text-rose-700'] } as const;
const Pill = ({ c }: { c: readonly [string, string] }) => <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${c[1]}`}>{c[0]}</span>;
const primary = 'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50';
const small = 'inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50';

export function AgentDashboardPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [props, setProps] = useState<Property[]>([]);
  const [visits, setVisits] = useState<VisitRequest[]>([]);
  const [comms, setComms] = useState<AgentCommission[]>([]);
  const [payouts, setPayouts] = useState<AgentPayout[]>([]);
  const [balance, setBalance] = useState(0);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<'commission' | 'payout' | null>(null);
  const [busy, setBusy] = useState(false);
  const [cLabel, setCLabel] = useState('');
  const [cAmount, setCAmount] = useState('');
  const [cProp, setCProp] = useState('');
  const [pAmount, setPAmount] = useState('');
  const [pPhone, setPPhone] = useState('');

  const load = useCallback(async () => {
    if (!profile) return;
    try {
      const [p, v, c, po, b] = await Promise.all([
        propertyService.getMyProperties(profile.id), visitService.getOwnerVisits(profile.id),
        agentService.commissions(profile.id), agentService.payouts(profile.id), agentService.balance(),
      ]);
      setProps(p); setVisits(v); setComms(c); setPayouts(po); setBalance(b);
    } catch (e: any) { setError(e.message || 'Chargement impossible.'); }
  }, [profile?.id]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (profile?.phone && !pPhone) setPPhone(profile.phone); }, [profile?.phone]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true); setError('');
    try { await fn(); await load(); } catch (e: any) { setError(e.message || 'Action impossible.'); } finally { setBusy(false); }
  };

  const online = props.filter((p) => p.published).length;
  const booked = visits.filter((v) => v.status === 'pending' || v.status === 'confirmed' || v.status === 'accepted').length;
  const done = visits.filter((v) => v.status === 'completed').length;
  const earned = comms.filter((c) => c.status === 'validated').reduce((s, c) => s + Number(c.amount), 0);
  const openVisits = visits.filter((v) => !['completed', 'cancelled', 'rejected'].includes(v.status as string));

  const stats = [
    { label: 'Annonces en ligne', value: online, icon: Megaphone },
    { label: 'Visites réservées', value: booked, icon: CalendarClock },
    { label: 'Visites effectuées', value: done, icon: CalendarCheck },
    { label: 'Commissions gagnées', value: fcfa(earned), icon: Coins },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="h-14 w-14 rounded-full object-cover" /> : <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-700">{(profile?.full_name || 'A').charAt(0)}</div>}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Agent immobilier</p>
            <h1 className="font-display text-xl font-bold text-ink">Bonjour {profile?.full_name}</h1>
            <p className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {profile?.agency_name}
              {profile?.verification_status === 'verified'
                ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700"><BadgeCheck className="h-3 w-3" /> Agent vérifié</span>
                : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">{profile?.verification_status === 'pending' ? 'Vérification en cours' : 'Non vérifié'}</span>}
            </p>
          </div>
        </div>
        <button className={primary} onClick={() => navigate('/agent/properties/create')}><Plus className="h-4 w-4" /> Publier un nouveau bien</button>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-slate-200 bg-white p-4">
            <s.icon className="h-4 w-4 text-brand-600" />
            <p className="mt-2 text-lg font-bold text-ink sm:text-xl">{s.value}</p>
            <p className="text-[11px] text-slate-500">{s.label}</p>
          </div>
        ))}
      </div>

      <Panel title="Mes annonces">
        {props.length === 0 ? <p className="text-sm text-slate-600">Aucune annonce pour le moment. Publiez votre premier bien.</p> : (
          <ul className="divide-y divide-slate-100">
            {props.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                {p.photos?.[0] ? <img src={p.photos[0]} alt="" className="h-12 w-16 rounded-md object-cover" /> : <div className="h-12 w-16 rounded-md bg-slate-100" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{p.title}</p>
                  <p className="truncate text-xs text-slate-500">{[p.neighborhood, p.city].filter(Boolean).join(', ')} · {fcfa(p.price)}</p>
                </div>
                <Pill c={p.published ? ['Actif', 'bg-emerald-50 text-emerald-700'] : ['En pause', 'bg-slate-100 text-slate-600']} />
                <div className="flex gap-1.5">
                  <Link to={`/properties/${p.slug || p.id}`} target="_blank" className={small} aria-label="Voir l'annonce"><Eye className="h-3.5 w-3.5" /></Link>
                  <Link to={`/agent/properties/${p.id}/edit`} className={small} aria-label="Modifier"><Pencil className="h-3.5 w-3.5" /></Link>
                  <button className={small} disabled={busy} aria-label={p.published ? 'Mettre en pause' : 'Réactiver'} onClick={() => act(() => propertyService.updateProperty(p.id, { published: !p.published }))}>{p.published ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}</button>
                  <button className={small} disabled={busy} aria-label="Supprimer" onClick={async () => { if (await dialog.confirm('Supprimer cette annonce ?', { danger: true })) act(() => propertyService.deleteProperty(p.id)); }}><Trash2 className="h-3.5 w-3.5 text-rose-600" /></button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Mes visites réservées">
        {openVisits.length === 0 ? <p className="text-sm text-slate-600">Aucune visite à venir.</p> : (
          <ul className="divide-y divide-slate-100">
            {openVisits.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{v.visitor_name} · {v.visitor_phone}</p>
                  <p className="truncate text-xs text-slate-500">{v.property?.title || 'Bien'} · {dateFr(v.preferred_date)} à {v.preferred_time}</p>
                </div>
                <a className={small} target="_blank" rel="noreferrer" href={waLink(v.visitor_phone, `Bonjour ${v.visitor_name}, je confirme votre visite de « ${v.property?.title || 'ce bien'} » le ${dateFr(v.preferred_date)} à ${v.preferred_time}.`)} onClick={() => v.status === 'pending' && visitService.updateVisitStatus(v.id, 'confirmed').then(load).catch(() => undefined)}><MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> Confirmer sur WhatsApp</a>
                <a className={small} href={`tel:${v.visitor_phone}`}><Phone className="h-3.5 w-3.5" /> Appeler</a>
                <button className={small} disabled={busy} onClick={() => act(() => visitService.updateVisitStatus(v.id, 'completed'))}>Visite effectuée</button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Mes commissions">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
          <div><p className="text-[11px] text-slate-500">Solde disponible</p><p className="text-xl font-bold text-ink">{fcfa(balance)}</p></div>
          <div className="flex gap-2">
            <button className={small} onClick={() => { setCLabel(''); setCAmount(''); setCProp(''); setModal('commission'); }}><Coins className="h-3.5 w-3.5" /> Déclarer un bien loué</button>
            <button className={primary + ' !h-8 !px-3 !text-xs'} disabled={balance <= 0} onClick={() => { setPAmount(String(balance)); setModal('payout'); }}><Wallet className="h-3.5 w-3.5" /> Retirer mes gains</button>
          </div>
        </div>
        {comms.length === 0 && payouts.length === 0 ? <p className="text-sm text-slate-600">Aucune commission pour le moment. Quand un bien est loué grâce à vous, déclarez-le : Daheemo valide puis crédite votre solde.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {comms.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1"><p className="truncate font-medium text-ink">{c.label}</p><p className="text-xs text-slate-500">{dateFr(c.created_at)}</p></div>
                <span className="font-semibold">{fcfa(c.amount)}</span><Pill c={COMM_LABEL[c.status]} />
                {c.status === 'pending' && <button className={small} disabled={busy} aria-label="Retirer la déclaration" onClick={() => act(() => agentService.deleteCommission(c.id))}><Trash2 className="h-3.5 w-3.5" /></button>}
              </li>
            ))}
            {payouts.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1"><p className="truncate font-medium text-ink">Retrait Mobile Money · {p.phone}</p><p className="text-xs text-slate-500">{dateFr(p.created_at)}</p></div>
                <span className="font-semibold text-slate-600">− {fcfa(p.amount)}</span><Pill c={PAYOUT_LABEL[p.status]} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {modal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <form className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-xl" onSubmit={(e) => {
            e.preventDefault();
            const run = modal === 'commission'
              ? () => agentService.declareCommission(profile!.id, cLabel.trim(), Number(cAmount), cProp || null)
              : () => agentService.requestPayout(Number(pAmount), 'momo', pPhone);
            act(run).then(() => setModal(null));
          }}>
            {modal === 'commission' ? (<>
              <h2 className="font-display text-lg font-bold text-ink">Déclarer un bien loué</h2>
              <div><label htmlFor="c-l" className={labelClass}>Bien / locataire</label><input id="c-l" required className={fieldClass} value={cLabel} onChange={(e) => setCLabel(e.target.value)} placeholder="ex. Appartement 2 chambres, Fidjrossè" /></div>
              <div><label htmlFor="c-p" className={labelClass}>Annonce liée (facultatif)</label>
                <select id="c-p" className={fieldClass} value={cProp} onChange={(e) => setCProp(e.target.value)}><option value="">—</option>{props.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></div>
              <div><label htmlFor="c-a" className={labelClass}>Commission (FCFA)</label><input id="c-a" required type="number" min={1} className={fieldClass} value={cAmount} onChange={(e) => setCAmount(e.target.value)} /></div>
              <p className="text-[11px] text-slate-500">Daheemo vérifie votre déclaration avant de créditer votre solde.</p>
            </>) : (<>
              <h2 className="font-display text-lg font-bold text-ink">Retirer mes gains</h2>
              <div><label htmlFor="p-a" className={labelClass}>Montant (FCFA) — max {fcfa(balance)}</label><input id="p-a" required type="number" min={1} max={balance} className={fieldClass} value={pAmount} onChange={(e) => setPAmount(e.target.value)} /></div>
              <div><label htmlFor="p-p" className={labelClass}>Numéro Mobile Money</label><input id="p-p" required className={fieldClass} value={pPhone} onChange={(e) => setPPhone(e.target.value)} /></div>
              <p className="text-[11px] text-slate-500">Votre demande est traitée par Daheemo, puis payée sur ce numéro.</p>
            </>)}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className={small + ' !h-10'} onClick={() => setModal(null)}>Annuler</button>
              <button type="submit" disabled={busy} className={primary}>Envoyer</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
