import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Check, Copy, FileText, Link2, Mail, MessageCircle, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { PageHeader, Panel, fieldClass, labelClass, useMyProperties, dateFr } from '../operations/shared';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Modal } from '../../../components/ui/Modal';
import { Input } from '../../../components/ui/Input';
import { MoneyInput } from '../../../components/ui/MoneyInput';
import { EmptyState } from '../../../components/ui/EmptyState';
import { pilothService, inviteUrl, type Invitation, type JoinRequest } from '../../../services/piloth/pilothService';
import { fcfa } from '../../../lib/rentMonths';
import { dialog } from '../../../lib/dialog';

export function InvitationsPage() {
  const base = useLocation().pathname.startsWith('/gestion') ? '/gestion' : '/dashboard';
  const { properties } = useMyProperties();
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState('');
  const [busy, setBusy] = useState('');

  const [propertyId, setPropertyId] = useState('');
  const [label, setLabel] = useState('');
  const [rent, setRent] = useState('');
  const [capacity, setCapacity] = useState('1');
  const [days, setDays] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const [i, r] = await Promise.all([pilothService.listInvitations(), pilothService.listJoinRequests()]);
      setInvitations(i); setRequests(r);
    } catch (e: any) { setError(e.message || 'Chargement impossible.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const used = useMemo(() => {
    const m = new Map<string, number>();
    requests.filter((r) => r.status !== 'rejected').forEach((r) => m.set(r.invitation_id, (m.get(r.invitation_id) || 0) + 1));
    return m;
  }, [requests]);
  const pending = requests.filter((r) => r.status === 'pending');

  const create = async () => {
    setError('');
    const prop = properties.find((p) => p.id === propertyId);
    if (!prop) return setError('Choisissez le bien.');
    if (label.trim().length < 3) return setError('Donnez un nom au dossier (ex. Studio, Appartement 1 chambre 1 salon).');
    if (!(Number(rent) > 0)) return setError('Indiquez le loyer mensuel.');
    const cap = Math.max(1, Math.min(200, Number(capacity) || 1));
    setBusy('create');
    try {
      await pilothService.createInvitation({ property_id: prop.id, user_id: prop.user_id, label: label.trim(), rent_amount: Number(rent), capacity: cap });
      setOpen(false); setLabel(''); setRent(''); setCapacity('1');
      await load();
    } catch (e: any) { setError(e.message || 'Création impossible.'); }
    finally { setBusy(''); }
  };

  const message = (inv: Invitation) =>
    `Bonjour, voici votre lien personnel pour rejoindre « ${inv.label} »${inv.property?.title ? ` (${inv.property.title})` : ''}. Remplissez le formulaire en 2 minutes : votre compte locataire est créé automatiquement : ${inviteUrl(inv.token)}`;

  const copy = async (inv: Invitation) => {
    try { await navigator.clipboard.writeText(inviteUrl(inv.token)); setCopied(inv.id); setTimeout(() => setCopied(''), 2000); }
    catch { await dialog.prompt('Copiez ce lien et envoyez-le à votre locataire :', { title: "Lien d'invitation", defaultValue: inviteUrl(inv.token), copyable: true, confirmLabel: 'Fermer' }); }
  };

  const toggle = async (inv: Invitation) => { await pilothService.setInvitationActive(inv.id, !inv.active).catch((e) => setError(e.message)); load(); };
  const remove = async (inv: Invitation) => {
    if (!(await dialog.confirm('Supprimer ce lien et ses demandes en attente ?', { danger: true }))) return;
    await pilothService.deleteInvitation(inv.id).catch((e) => setError(e.message)); load();
  };

  const viewDoc = async (r: JoinRequest) => {
    if (!r.id_document_path) return;
    try { window.open(await pilothService.documentUrl(r.id_document_path), '_blank', 'noopener'); }
    catch (e: any) { setError(e.message || 'Document illisible.'); }
  };

  const approve = async (r: JoinRequest) => {
    setBusy(r.id); setError(''); setNotice('');
    try {
      await pilothService.approveRequest(r.id, days[r.id] ? Math.max(1, Math.min(31, Number(days[r.id]) || 5)) : null);
      setNotice(`${r.full_name} est enregistré(e) avec son contrat. Retrouvez-le dans « Locataires ».`);
      await load();
    } catch (e: any) { setError(e.message || 'Validation impossible.'); }
    finally { setBusy(''); }
  };
  const reject = async (r: JoinRequest) => {
    const reason = await dialog.prompt('Vous pouvez indiquer un motif (facultatif).', { title: 'Refuser cette demande', placeholder: 'Motif du refus', confirmLabel: 'Refuser' });
    if (reason === null) return;
    setBusy(r.id);
    await pilothService.rejectRequest(r.id, reason).catch((e) => setError(e.message));
    setBusy(''); load();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invitations locataires"
        description="Envoyez un lien unique par dossier : le locataire remplit ses informations en 2 minutes et son compte est créé automatiquement. L'enregistrement manuel reste disponible dans « Locataires »."
        action={<Button onClick={() => { setError(''); setOpen(true); }}><Plus className="mr-1.5 h-4 w-4" />Nouvelle invitation</Button>}
      />
      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {notice && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700">{notice}</div>}

      {pending.length > 0 && (
        <Panel title={`Locataires à valider (${pending.length})`}>
          <div className="divide-y divide-slate-100">
            {pending.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-[220px]">
                  <div className="font-semibold text-slate-900">{r.full_name}</div>
                  <div className="text-xs text-slate-500">{r.phone}{r.email ? ` · ${r.email}` : ''}{r.profession ? ` · ${r.profession}` : ''}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">« {r.invitation?.label} » · {r.invitation?.property?.title} · loyer {fcfa(r.invitation?.rent_amount || 0)} · entrée le {dateFr(r.move_in_date)}</div>
                  <div className="mt-1 flex gap-1.5">
                    {r.pay_online && <Badge variant="success">Paiement en ligne</Badge>}
                    {r.id_document_path && <button onClick={() => viewDoc(r)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700 hover:underline"><FileText className="h-3 w-3" />Voir la pièce d'identité</button>}
                  </div>
                </div>
                <div className="flex items-end gap-2">
                  <div>
                    <label className="mb-0.5 block text-[10px] font-semibold uppercase text-slate-500">Jour de paiement</label>
                    <input type="number" min={1} max={31} className="h-9 w-20 rounded-lg border border-slate-300 px-2 text-sm" value={days[r.id] ?? ''} placeholder="auto" onChange={(e) => setDays((d) => ({ ...d, [r.id]: e.target.value }))} />
                  </div>
                  <Button size="sm" isLoading={busy === r.id} onClick={() => approve(r)}><Check className="mr-1 h-4 w-4" />Valider</Button>
                  <Button size="sm" variant="ghost" onClick={() => reject(r)}><X className="mr-1 h-4 w-4" />Refuser</Button>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      )}

      {loading ? <div className="h-24 animate-pulse rounded-md bg-slate-200" /> : invitations.length === 0 ? (
        <EmptyState icon={UserPlus} title="Aucune invitation" description="Créez un lien par dossier (ex. « Studio 30 000 F × 2 »). Un bien avec un seul logement = un seul lien, un seul locataire." actionLabel="Créer une invitation" onAction={() => setOpen(true)} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {invitations.map((inv) => {
            const taken = used.get(inv.id) || 0;
            const expired = new Date(inv.expires_at).getTime() < Date.now();
            return (
              <div key={inv.id} className="space-y-3 rounded-md border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">{inv.label}</div>
                    <div className="text-xs text-slate-500">{inv.property?.title} · {[inv.property?.neighborhood, inv.property?.city].filter(Boolean).join(', ')}</div>
                  </div>
                  <Badge variant={inv.active && !expired ? 'success' : 'default'}>{expired ? 'Expiré' : inv.active ? 'Actif' : 'Désactivé'}</Badge>
                </div>
                <p className="rounded-lg bg-brand-50 px-2.5 py-2 text-[11px] text-brand-800">Invitez vos locataires <b>{inv.label}</b> à rejoindre Piloth : envoyez-leur ce lien, il ne sert que pour cette catégorie.</p>
                <div className="flex items-center justify-between text-xs"><span className="text-slate-500">Loyer</span><b>{fcfa(inv.rent_amount)}</b></div>
                <div className="flex items-center justify-between text-xs"><span className="text-slate-500">Places prises</span><b>{taken} / {inv.capacity}</b></div>
                <div className="flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600"><Link2 className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{inviteUrl(inv.token)}</span></div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => copy(inv)}>{copied === inv.id ? <Check className="mr-1 h-4 w-4" /> : <Copy className="mr-1 h-4 w-4" />}{copied === inv.id ? 'Copié' : 'Copier'}</Button>
                  <a href={`https://wa.me/?text=${encodeURIComponent(message(inv))}`} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:border-emerald-600 hover:text-emerald-700"><MessageCircle className="mr-1 h-4 w-4" />WhatsApp</a>
                  <a href={`sms:?&body=${encodeURIComponent(message(inv))}`} className="inline-flex h-9 items-center rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:border-slate-500">SMS</a>
                  <a href={`mailto:?subject=${encodeURIComponent('Votre lien pour rejoindre votre logement')}&body=${encodeURIComponent(message(inv))}`} className="inline-flex h-9 items-center rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:border-slate-500"><Mail className="mr-1 h-4 w-4" />E-mail</a>
                  <Button size="sm" variant="ghost" onClick={() => toggle(inv)}>{inv.active ? 'Désactiver' : 'Réactiver'}</Button>
                  <button onClick={() => remove(inv)} className="rounded p-2 text-slate-400 hover:text-rose-600" title="Supprimer"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p className="text-[11px] text-slate-500">Besoin d'enregistrer un locataire sans lien ? <a className="font-semibold text-brand-700 hover:underline" href={`${base}/tenants/create`}>Enregistrement manuel</a>.</p>

      <Modal isOpen={open} onClose={() => setOpen(false)} title="Nouvelle invitation" description="Un lien par dossier (groupe de logements identiques).">
        <div className="space-y-4 pt-4">
          <div>
            <label className={labelClass}>Bien</label>
            <select className={fieldClass} value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
              <option value="">Choisir un bien…</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          <Input label="Dossier" placeholder="ex. Appartement 1 chambre 1 salon" value={label} onChange={(e) => setLabel(e.target.value)} />
          <div className="grid grid-cols-2 gap-3">
            <div><label className={labelClass}>Loyer mensuel (FCFA)</label><MoneyInput className={fieldClass} value={rent} onValueChange={setRent} placeholder="50 000" /></div>
            <div><label className={labelClass}>Nombre de logements</label><input type="number" min={1} max={200} className={fieldClass} value={capacity} onChange={(e) => setCapacity(e.target.value)} /></div>
          </div>
          <p className="text-[11px] text-slate-500">Le lien cesse de fonctionner une fois toutes les places prises ; il est valable 60 jours.</p>
          {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">{error}</div>}
          <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Annuler</Button><Button isLoading={busy === 'create'} onClick={create}>Créer le lien</Button></div>
        </div>
      </Modal>
    </div>
  );
}
