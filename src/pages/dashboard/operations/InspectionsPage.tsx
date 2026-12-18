import React, { useEffect, useState } from 'react';
import { ClipboardCheck, X, Trash2 } from 'lucide-react';
import { inspectionService } from '../../../services/collection';
import { contractService } from '../../../services/contracts/contractService';
import { storageService } from '../../../services/storage/storageService';
import type { Contract, PropertyInspection } from '../../../types';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { PageHeader, Panel, fieldClass, labelClass, useMyProperties, dateFr } from './shared';
import { dialog } from '../../../lib/dialog';

type Cond = PropertyInspection['overall_condition'];
const CONDITIONS: Record<Cond, string> = { excellent: 'Excellent', good: 'Bon', fair: 'Moyen', poor: 'Mauvais' };
const DEFAULT_ROOMS = ['Salon', 'Chambre', 'Cuisine', 'Salle d\'eau'];

export function InspectionsPage() {
  const { properties, nameOf } = useMyProperties();
  const [items, setItems] = useState<PropertyInspection[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [propertyId, setPropertyId] = useState('');
  const [contractId, setContractId] = useState('');
  const [kind, setKind] = useState<'entry' | 'exit'>('entry');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [overall, setOverall] = useState<Cond>('good');
  const [rooms, setRooms] = useState(DEFAULT_ROOMS.map((name) => ({ name, condition: 'good' as Cond, note: '' })));
  const [photos, setPhotos] = useState<string[]>([]);
  const [notes, setNotes] = useState('');

  const load = () => inspectionService.list().then(setItems).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    contractService.getMyContracts().then(setContracts).catch(() => setContracts([]));
  }, []);

  const propertyContracts = contracts.filter((c) => c.property_id === propertyId);

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    try {
      const urls: string[] = [];
      for (const f of files) urls.push(await storageService.uploadPropertyPhoto(f, 'inspections'));
      setPhotos((p) => [...p, ...urls]);
    } catch {
      setError('Chargement des photos impossible.');
    }
    e.target.value = '';
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyId) return setError('Choisissez un bien.');
    setSaving(true);
    setError('');
    try {
      await inspectionService.create({
        property_id: propertyId,
        contract_id: contractId || null,
        kind,
        inspected_on: date,
        overall_condition: overall,
        rooms: rooms.filter((r) => r.name.trim()),
        photos,
        notes: notes.trim() || undefined,
      });
      setOpen(false);
      setPhotos([]);
      setNotes('');
      await load();
    } catch (err: any) {
      setError(err.message || "Enregistrement impossible. La migration 0007 est-elle appliquée ?");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="États des lieux"
        description="Constats d'entrée et de sortie, avec photos, liés à un bien et à un contrat."
        action={!open && <Button onClick={() => setOpen(true)}>Nouvel état des lieux</Button>}
      />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

      {open && (
        <form onSubmit={save}>
          <Panel title="Nouvel état des lieux">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="in-prop" className={labelClass}>Bien</label>
                <select id="in-prop" required value={propertyId} onChange={(e) => { setPropertyId(e.target.value); setContractId(''); }} className={fieldClass}>
                  <option value="">Choisir…</option>
                  {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="in-contract" className={labelClass}>Contrat lié</label>
                <select id="in-contract" value={contractId} onChange={(e) => setContractId(e.target.value)} className={fieldClass} disabled={!propertyId}>
                  <option value="">Aucun</option>
                  {propertyContracts.map((c) => <option key={c.id} value={c.id}>Bail du {dateFr(c.start_date)}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="in-kind" className={labelClass}>Type</label>
                <select id="in-kind" value={kind} onChange={(e) => setKind(e.target.value as 'entry' | 'exit')} className={fieldClass}>
                  <option value="entry">Entrée</option>
                  <option value="exit">Sortie</option>
                </select>
              </div>
              <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <div>
                <label htmlFor="in-overall" className={labelClass}>État général</label>
                <select id="in-overall" value={overall} onChange={(e) => setOverall(e.target.value as Cond)} className={fieldClass}>
                  {Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <span className={labelClass}>Pièce par pièce</span>
              {rooms.map((r, i) => (
                <div key={i} className="grid grid-cols-[1fr_120px_1fr_auto] gap-2">
                  <input aria-label="Pièce" value={r.name} onChange={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className={fieldClass} />
                  <select aria-label="État" value={r.condition} onChange={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, condition: e.target.value as Cond } : x)))} className={fieldClass}>
                    {Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <input aria-label="Remarque" placeholder="Remarque" value={r.note} onChange={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, note: e.target.value } : x)))} className={fieldClass} />
                  <button type="button" aria-label="Retirer la pièce" onClick={() => setRooms(rooms.filter((_, j) => j !== i))} className="px-2 text-slate-400 hover:text-rose-600"><X className="h-4 w-4" /></button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setRooms([...rooms, { name: '', condition: 'good', note: '' }])}>Ajouter une pièce</Button>
            </div>

            <div>
              <label className="cursor-pointer text-xs font-semibold text-brand-700 hover:underline">
                Ajouter des photos
                <input type="file" accept="image/*" multiple onChange={addPhotos} className="sr-only" />
              </label>
              {photos.length > 0 && (
                <div className="mt-2 grid grid-cols-4 gap-2">
                  {photos.map((u, i) => <img key={i} src={u} alt={`Constat ${i + 1}`} className="aspect-4/3 rounded border border-slate-200 object-cover" />)}
                </div>
              )}
            </div>
            <div>
              <label htmlFor="in-notes" className={labelClass}>Observations</label>
              <textarea id="in-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm focus:border-brand-600 focus:outline-none" />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
              <Button type="submit" isLoading={saving}>Enregistrer</Button>
            </div>
          </Panel>
        </form>
      )}

      {items.length === 0 && !open ? (
        <EmptyState icon={ClipboardCheck} title="Aucun état des lieux" description="Documentez l'état du bien à l'entrée et à la sortie du locataire pour éviter les litiges sur la caution." />
      ) : (
        <ul className="space-y-3">
          {items.map((it) => (
            <li key={it.id} className="rounded-md border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{nameOf(it.property_id)}</p>
                  <p className="text-xs text-slate-500">{it.kind === 'entry' ? 'Entrée' : 'Sortie'} · {dateFr(it.inspected_on)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={it.overall_condition === 'poor' ? 'danger' : it.overall_condition === 'fair' ? 'warning' : 'success'}>{CONDITIONS[it.overall_condition]}</Badge>
                  <button aria-label="Supprimer" onClick={async () => (await dialog.confirm('Supprimer cet état des lieux ?', { danger: true })) && inspectionService.remove(it.id).then(load)} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              {it.rooms.length > 0 && <p className="mt-2 text-xs text-slate-600">{it.rooms.map((r) => `${r.name} : ${CONDITIONS[r.condition]}`).join(' · ')}</p>}
              {it.notes && <p className="mt-1 text-xs text-slate-500">{it.notes}</p>}
              {it.photos.length > 0 && (
                <div className="mt-2 flex gap-2 overflow-x-auto">
                  {it.photos.map((u, i) => <img key={i} src={u} alt={`Photo ${i + 1}`} loading="lazy" className="h-16 w-24 shrink-0 rounded border border-slate-200 object-cover" />)}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
