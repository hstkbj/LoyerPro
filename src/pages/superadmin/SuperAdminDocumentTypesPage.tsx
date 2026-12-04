import React, { useEffect, useState } from 'react';
import { documentTypeService, type DocumentType } from '../../services/verification/documentTypeService';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Trash2 } from 'lucide-react';

const APPLIES: Record<DocumentType['applies_to'], string> = { both: 'Propriétaires et agences', owner: 'Propriétaires', agency: 'Agences' };

export function SuperAdminDocumentTypesPage() {
  const [items, setItems] = useState<DocumentType[]>([]);
  const [error, setError] = useState('');
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [appliesTo, setAppliesTo] = useState<DocumentType['applies_to']>('both');
  const [required, setRequired] = useState(true);

  const load = () => documentTypeService.listAll().then(setItems).catch((e) => setError(`${e.message} (la migration 0008 est-elle appliquée ?)`));
  useEffect(() => { load(); }, []);

  const run = async (fn: () => Promise<void>) => {
    setError('');
    try { await fn(); await load(); } catch (e: any) { setError(e.message); }
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (label.trim().length < 2) return setError('Donnez un nom au document.');
    run(async () => {
      await documentTypeService.save({ label, description, applies_to: appliesTo, required, active: true, sort_order: items.length + 1 });
      setLabel(''); setDescription('');
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Documents de validation</h1>
        <p className="text-xs text-slate-500">Les documents listés ici sont demandés à l'inscription des propriétaires et des agences.</p>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

      <form onSubmit={add} className="space-y-3 rounded-md border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-900">Ajouter un document</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Nom du document" placeholder="ex. Titre foncier" value={label} onChange={(e) => setLabel(e.target.value)} />
          <Input label="Précision affichée (facultatif)" placeholder="ex. Page avec photo" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div>
            <label htmlFor="dt-applies" className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700">Demandé à</label>
            <select id="dt-applies" value={appliesTo} onChange={(e) => setAppliesTo(e.target.value as DocumentType['applies_to'])} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
              {Object.entries(APPLIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <label className="flex items-end gap-2 pb-2 text-sm text-slate-700">
            <input type="checkbox" checked={required} onChange={(e) => setRequired(e.target.checked)} className="rounded text-brand-600" /> Obligatoire
          </label>
        </div>
        <Button type="submit">Ajouter</Button>
      </form>

      <ul className="space-y-2">
        {items.map((t) => (
          <li key={t.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-white p-3 text-xs shadow-xs ${t.active ? '' : 'opacity-60'}`}>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">{t.label}</p>
              <p className="text-slate-500">{APPLIES[t.applies_to]} · {t.required ? 'obligatoire' : 'facultatif'}{t.description ? ` · ${t.description}` : ''}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={t.required} onChange={(e) => run(() => documentTypeService.save({ ...t, required: e.target.checked }))} className="rounded text-brand-600" />Obligatoire</label>
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={t.active} onChange={(e) => run(() => documentTypeService.save({ ...t, active: e.target.checked }))} className="rounded text-brand-600" />Affiché</label>
              <button aria-label={`Supprimer ${t.label}`} onClick={() => window.confirm(`Supprimer « ${t.label} » ? Les documents déjà envoyés restent visibles.`) && run(() => documentTypeService.remove(t.id))} className="text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
            </div>
          </li>
        ))}
        {items.length === 0 && !error && <li className="text-xs text-slate-500">Aucun document défini : les valeurs par défaut (pièce d'identité, RCCM pour les agences) sont utilisées.</li>}
      </ul>
    </div>
  );
}
