import React, { useEffect, useState } from 'react';
import { Wrench } from 'lucide-react';
import { interventionService } from '../../../services/collection';
import type { Intervention, InterventionStatus } from '../../../types';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Input } from '../../../components/ui/Input';
import { PageHeader, Panel, fieldClass, labelClass, useMyProperties, dateFr } from './shared';

const CATEGORIES: Record<Intervention['category'], string> = {
  plumbing: 'Plomberie', electricity: 'Électricité', cleaning: 'Ménage', painting: 'Peinture', security: 'Sécurité', other: 'Autre',
};
const STATUSES: Record<InterventionStatus, string> = { open: 'Ouverte', in_progress: 'En cours', done: 'Terminée', cancelled: 'Annulée' };
const PRIORITIES = { low: 'Basse', normal: 'Normale', urgent: 'Urgente' } as const;

export function InterventionsPage() {
  const { properties, nameOf } = useMyProperties();
  const [items, setItems] = useState<Intervention[]>([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<'all' | InterventionStatus>('all');
  const [propertyId, setPropertyId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Intervention['category']>('other');
  const [priority, setPriority] = useState<Intervention['priority']>('normal');
  const [reportedBy, setReportedBy] = useState('');

  const load = () => interventionService.list().then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyId || !title.trim()) return setError('Choisissez un bien et décrivez le problème.');
    try {
      await interventionService.create({ property_id: propertyId, title: title.trim(), description: description.trim() || undefined, category, priority, status: 'open', reported_by: reportedBy.trim() || undefined });
      setOpen(false); setTitle(''); setDescription(''); setError('');
      await load();
    } catch (err: any) {
      setError(err.message || "Enregistrement impossible. La migration 0007 est-elle appliquée ?");
    }
  };

  const setStatus = async (it: Intervention, status: InterventionStatus) => {
    await interventionService.update(it.id, { status, resolved_at: status === 'done' ? new Date().toISOString() : null });
    load();
  };

  const shown = items.filter((i) => filter === 'all' || i.status === filter);

  return (
    <div className="space-y-6">
      <PageHeader title="Interventions" description="Demandes d'entretien et de réparation, de la déclaration à la résolution." action={!open && <Button onClick={() => setOpen(true)}>Nouvelle demande</Button>} />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {open && (
        <form onSubmit={save}>
          <Panel title="Nouvelle intervention">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="iv-prop" className={labelClass}>Bien</label>
                <select id="iv-prop" value={propertyId} onChange={(e) => setPropertyId(e.target.value)} className={fieldClass} required>
                  <option value="">Choisir…</option>
                  {properties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </div>
              <Input label="Objet" required placeholder="ex. Fuite sous l'évier" value={title} onChange={(e) => setTitle(e.target.value)} />
              <div>
                <label htmlFor="iv-cat" className={labelClass}>Catégorie</label>
                <select id="iv-cat" value={category} onChange={(e) => setCategory(e.target.value as Intervention['category'])} className={fieldClass}>
                  {Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="iv-prio" className={labelClass}>Priorité</label>
                <select id="iv-prio" value={priority} onChange={(e) => setPriority(e.target.value as Intervention['priority'])} className={fieldClass}>
                  {Object.entries(PRIORITIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <Input label="Signalé par" placeholder="Locataire, gardien…" value={reportedBy} onChange={(e) => setReportedBy(e.target.value)} />
            </div>
            <textarea aria-label="Détails" rows={3} placeholder="Détails" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm focus:border-brand-600 focus:outline-none" />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
              <Button type="submit">Enregistrer</Button>
            </div>
          </Panel>
        </form>
      )}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par statut">
        {(['all', 'open', 'in_progress', 'done', 'cancelled'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)} className={`rounded-full border px-3 py-1 text-xs font-medium ${filter === s ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
            {s === 'all' ? 'Toutes' : STATUSES[s]}
          </button>
        ))}
      </div>
      {shown.length === 0 && !open ? (
        <EmptyState icon={Wrench} title="Aucune intervention" description="Les demandes d'entretien de vos biens apparaîtront ici avec leur statut." />
      ) : (
        <ul className="space-y-3">
          {shown.map((it) => (
            <li key={it.id} className="rounded-md border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-slate-900">{it.title}</p>
                  <p className="text-xs text-slate-500">{nameOf(it.property_id)} · {CATEGORIES[it.category]} · {dateFr(it.created_at)}{it.reported_by ? ` · ${it.reported_by}` : ''}</p>
                </div>
                <div className="flex items-center gap-2">
                  {it.priority === 'urgent' && <Badge variant="danger">Urgente</Badge>}
                  <select aria-label="Statut" value={it.status} onChange={(e) => setStatus(it, e.target.value as InterventionStatus)} className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs">
                    {Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </div>
              {it.description && <p className="mt-2 text-xs text-slate-600">{it.description}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
