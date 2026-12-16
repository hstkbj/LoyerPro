import React, { useState } from 'react';
import { Building, Building2, Check, DoorOpen, Home, Landmark, MoreHorizontal, Plus, Store, Trash2, UtensilsCrossed, Warehouse, Briefcase } from 'lucide-react';
import { MoneyInput } from '../ui/MoneyInput';
import { fieldClass, labelClass } from '../../pages/dashboard/operations/shared';
import {
  APARTMENT_TYPES, PROPERTY_KINDS, kindOf, newCategory, totalMonthly, totalUnits, unitPrice,
  type KindId, type PropertyDraft,
} from '../../lib/pilothCatalog';
import { fcfa } from '../../lib/rentMonths';

const KIND_ICONS: Record<KindId, React.ComponentType<{ className?: string }>> = {
  apartment: Building2, house: Home, personal_entry: DoorOpen, villa: Landmark, office: Briefcase,
  shop: Store, building: Building, warehouse: Warehouse, bar: UtensilsCrossed, other: MoreHorizontal,
};

interface StepProps {
  draft: PropertyDraft;
  setDraft: React.Dispatch<React.SetStateAction<PropertyDraft>>;
}

/** 1. « Quel type de bien souhaitez-vous enregistrer ? » — chaque type avec son icône. */
export function KindStep({ draft, setDraft }: StepProps) {
  const pick = (id: KindId) => setDraft((d) => (d.kind === id ? d : { ...d, kind: id, categories: [], apartmentCount: '', rooms: '', rent: '', charges: '' }));
  return (
    <div>
      <span className={labelClass}>1. Quel type de bien souhaitez-vous enregistrer ?</span>
      <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {PROPERTY_KINDS.map((k) => {
          const Icon = KIND_ICONS[k.id];
          const on = draft.kind === k.id;
          return (
            <button key={k.id} type="button" onClick={() => pick(k.id)} aria-pressed={on}
              className={`relative flex flex-col items-center gap-1.5 rounded-xl border px-2 py-4 text-center text-xs font-semibold transition ${on ? 'border-brand-600 bg-brand-50 text-brand-700 shadow-xs' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'}`}>
              {on && <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-brand-600 text-white"><Check className="h-3 w-3" /></span>}
              <Icon className="h-7 w-7" />
              {k.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** 2. « Décrivons votre bien » — le formulaire s'adapte au type choisi. */
export function DescribeStep({ draft, setDraft }: StepProps) {
  const kind = kindOf(draft.kind);
  const [aptType, setAptType] = useState('');
  const [customLabel, setCustomLabel] = useState('');
  const [count, setCount] = useState('1');
  const [rent, setRent] = useState('');
  const [charges, setCharges] = useState('');
  const [err, setErr] = useState('');

  if (!kind) return <p className="text-sm text-slate-500">Choisissez d'abord le type de bien.</p>;

  // ---- Maison / Villa / Entrée personnelle / Locaux : une seule catégorie, créée automatiquement ----
  if (kind.group !== 'apartment') {
    const isHouse = kind.group === 'house';
    const quick = isHouse ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
    const rooms = Number(draft.rooms) || 0;
    return (
      <div className="space-y-5">
        <div>
          <span className={labelClass}>{isHouse ? 'Combien de chambres ?' : 'Nombre de pièces'}</span>
          <div className="mt-2 flex flex-wrap gap-2">
            {quick.map((n) => (
              <button key={n} type="button" onClick={() => setDraft((d) => ({ ...d, rooms: String(n) }))}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${rooms === n ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}>
                {isHouse ? `${n} Chambre${n > 1 ? 's' : ''} 1 Salon` : `${n} pièce${n > 1 ? 's' : ''}`}
              </button>
            ))}
            <input type="number" min={1} max={99} inputMode="numeric" placeholder="Autre nombre" value={quick.includes(rooms) ? '' : draft.rooms}
              onChange={(e) => setDraft((d) => ({ ...d, rooms: e.target.value }))} className="h-9 w-32 rounded-full border border-slate-300 px-3 text-xs" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div><label className={labelClass}>Loyer mensuel (FCFA)</label><MoneyInput className={fieldClass} value={draft.rent} onValueChange={(v) => setDraft((d) => ({ ...d, rent: v }))} placeholder="200 000" /></div>
          <div><label className={labelClass}>Charges (FCFA)</label><MoneyInput className={fieldClass} value={draft.charges} onValueChange={(v) => setDraft((d) => ({ ...d, charges: v }))} placeholder="5 000" /></div>
        </div>
        {rooms > 0 && Number(draft.rent) > 0 && (
          <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
            Une catégorie est créée automatiquement : <b>{kind.label} de {rooms} {isHouse ? `Chambre${rooms > 1 ? 's' : ''} 1 Salon` : `pièce${rooms > 1 ? 's' : ''}`}</b> · {fcfa(unitPrice(draft))}
          </p>
        )}
      </div>
    );
  }

  // ---- Appartements : nombre total, puis une catégorie par type ----
  const total = Number(draft.apartmentCount) || 0;
  const used = totalUnits(draft.categories);
  const left = Math.max(0, total - used);
  const label = aptType === 'custom' ? customLabel.trim() : APARTMENT_TYPES.find((t) => t.id === aptType)?.label || '';
  const rooms = aptType === 'custom' ? null : APARTMENT_TYPES.find((t) => t.id === aptType)?.rooms ?? null;

  const add = () => {
    setErr('');
    const n = Number(count);
    if (!total) return setErr("Indiquez d'abord le nombre d'appartements.");
    if (!label) return setErr("Choisissez le type d'appartement.");
    if (!(n >= 1)) return setErr('Indiquez combien il y en a.');
    if (n > left) return setErr(`Il ne reste que ${left} appartement${left > 1 ? 's' : ''} à répartir.`);
    if (!(Number(rent) > 0)) return setErr('Indiquez le loyer.');
    setDraft((d) => ({ ...d, categories: [...d.categories, newCategory({ kind: aptType, label, rooms, count: n, rent, charges })] }));
    setAptType(''); setCustomLabel(''); setCount('1'); setRent(''); setCharges('');
  };

  return (
    <div className="space-y-5">
      <div>
        <label className={labelClass}>Combien d'appartements ?</label>
        <div className="mt-1 flex flex-wrap gap-2">
          {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => (
            <button key={n} type="button" onClick={() => setDraft((d) => ({ ...d, apartmentCount: String(n) }))}
              className={`h-9 min-w-9 rounded-full border px-3 text-xs font-semibold ${total === n ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}>{n}</button>
          ))}
          <input type="number" min={1} max={200} inputMode="numeric" placeholder="Autre" value={[1, 2, 3, 4, 5, 6, 8, 10].includes(total) ? '' : draft.apartmentCount}
            onChange={(e) => setDraft((d) => ({ ...d, apartmentCount: e.target.value }))} className="h-9 w-20 rounded-full border border-slate-300 px-3 text-xs" />
        </div>
      </div>

      {draft.categories.length > 0 && (
        <div className="space-y-2">
          <span className={labelClass}>Configuration des logements</span>
          {draft.categories.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm">
              <div>
                <div className="font-semibold text-slate-900">{c.label} ×{c.count}</div>
                <div className="text-[11px] text-slate-500">{fcfa(unitPrice(c))} chacun{Number(c.charges) > 0 ? ` (dont ${fcfa(Number(c.charges))} de charges)` : ''} · {fcfa(unitPrice(c) * c.count)} / mois</div>
              </div>
              <button type="button" aria-label="Retirer la catégorie" onClick={() => setDraft((d) => ({ ...d, categories: d.categories.filter((x) => x.id !== c.id) }))} className="rounded p-1.5 text-slate-400 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          <div className="flex justify-between rounded-lg bg-brand-50 px-3 py-2 text-xs">
            <span className="text-slate-600">Total logements : <b className="text-slate-900">{used}</b>{total ? ` / ${total}` : ''}</span>
            <span className="text-slate-600">Loyers par mois : <b className="text-brand-700">{fcfa(totalMonthly(draft.categories))}</b></span>
          </div>
        </div>
      )}

      {left > 0 && total > 0 && (
        <div className="space-y-3 rounded-xl border border-dashed border-slate-300 p-3">
          <span className={labelClass}>{draft.categories.length ? 'Ajouter une catégorie' : 'Type d\'appartement'} ({left} à répartir)</span>
          <div className="flex flex-wrap gap-2">
            {APARTMENT_TYPES.map((t) => (
              <button key={t.id} type="button" onClick={() => setAptType(t.id)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${aptType === t.id ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}>{t.label}</button>
            ))}
            <button type="button" onClick={() => setAptType('custom')}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${aptType === 'custom' ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}>Autre type…</button>
          </div>
          {aptType === 'custom' && <input className={fieldClass} placeholder="Ex. Duplex 4 Chambres" maxLength={60} value={customLabel} onChange={(e) => setCustomLabel(e.target.value)} />}
          {aptType && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div><label className={labelClass}>Combien ?</label><input type="number" min={1} max={left} inputMode="numeric" className={fieldClass} value={count} onChange={(e) => setCount(e.target.value)} /></div>
              <div><label className={labelClass}>Loyer (FCFA)</label><MoneyInput className={fieldClass} value={rent} onValueChange={setRent} placeholder="45 000" /></div>
              <div><label className={labelClass}>Charges (FCFA)</label><MoneyInput className={fieldClass} value={charges} onValueChange={setCharges} placeholder="0" /></div>
            </div>
          )}
          {err && <p className="text-xs text-rose-600">{err}</p>}
          {aptType && <button type="button" onClick={add} className="inline-flex h-9 items-center rounded-lg border border-brand-600 px-3 text-xs font-semibold text-brand-700 hover:bg-brand-50"><Plus className="mr-1 h-4 w-4" />Ajouter cette catégorie</button>}
        </div>
      )}
    </div>
  );
}

/** 3. « Où se trouve votre bien ? » + occupation actuelle. */
export function LocationStep({ draft, setDraft, countries, cities }: StepProps & { countries: string[]; cities: string[] }) {
  const units = totalUnits(draft.categories.length ? draft.categories : []) || (kindOf(draft.kind)?.group === 'apartment' ? Number(draft.apartmentCount) || 0 : 1);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Pays</label>
          <select className={fieldClass} value={draft.country} onChange={(e) => setDraft((d) => ({ ...d, country: e.target.value }))}>
            {countries.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label className={labelClass}>Ville</label>
          <input className={fieldClass} list="piloth-cities" placeholder="Ex. Cotonou" value={draft.city} onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))} />
          <datalist id="piloth-cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div><label className={labelClass}>Quartier</label><input className={fieldClass} placeholder="Ex. Fidjrossè" value={draft.neighborhood} onChange={(e) => setDraft((d) => ({ ...d, neighborhood: e.target.value }))} /></div>
        <div><label className={labelClass}>Rue ou indication</label><input className={fieldClass} placeholder="Ex. Rue 123, près de l'église" value={draft.street} onChange={(e) => setDraft((d) => ({ ...d, street: e.target.value }))} /></div>
      </div>
      <div>
        <span className={labelClass}>Votre bien est-il occupé aujourd'hui ?</span>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {[{ v: true, l: 'Oui' }, { v: false, l: 'Non' }].map((o) => (
            <button key={String(o.v)} type="button" onClick={() => setDraft((d) => ({ ...d, occupied: o.v, occupiedUnits: o.v ? d.occupiedUnits : '' }))}
              className={`rounded-lg border py-2.5 text-sm font-semibold ${draft.occupied === o.v ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 text-slate-700 hover:border-slate-400'}`}>{o.l}</button>
          ))}
        </div>
        {draft.occupied && units > 1 && (
          <div className="mt-3">
            <label className={labelClass}>Combien de logements sont occupés ? (sur {units})</label>
            <input type="number" min={0} max={units} inputMode="numeric" className={`${fieldClass} max-w-[140px]`} value={draft.occupiedUnits} onChange={(e) => setDraft((d) => ({ ...d, occupiedUnits: e.target.value }))} />
          </div>
        )}
      </div>
    </div>
  );
}
