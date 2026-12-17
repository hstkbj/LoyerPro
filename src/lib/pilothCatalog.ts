import type { PropertyType, UsageCategory } from '../types';

export type KindId = 'apartment' | 'house' | 'personal_entry' | 'villa' | 'office' | 'shop' | 'building' | 'warehouse' | 'bar' | 'other';
/** Comportement du formulaire : appartement (plusieurs catégories), maison (chambres), local (pièces). */
export type KindGroup = 'apartment' | 'house' | 'premises';

export const PROPERTY_KINDS: { id: KindId; label: string; type: PropertyType; usage: UsageCategory; group: KindGroup }[] = [
  { id: 'apartment', label: 'Appartement', type: 'Appartement', usage: 'residential', group: 'apartment' },
  { id: 'house', label: 'Maison', type: 'Maison personnelle', usage: 'residential', group: 'house' },
  { id: 'personal_entry', label: 'Entrée personnelle', type: 'Entrée personnelle', usage: 'residential', group: 'house' },
  { id: 'villa', label: 'Villa', type: 'Villa', usage: 'residential', group: 'house' },
  { id: 'office', label: 'Bureau / Hall', type: 'Bureau', usage: 'professional', group: 'premises' },
  { id: 'shop', label: 'Boutique', type: 'Boutique', usage: 'commercial', group: 'premises' },
  { id: 'building', label: 'Immeuble', type: 'Immeuble', usage: 'residential', group: 'premises' },
  { id: 'warehouse', label: 'Magasin / Entrepôt', type: 'Magasin / Entrepôt', usage: 'commercial', group: 'premises' },
  { id: 'bar', label: 'Bar / Restaurant', type: 'Bar / Restaurant', usage: 'commercial', group: 'premises' },
  { id: 'other', label: 'Autres', type: 'Autres', usage: 'special', group: 'premises' },
];

export const kindOf = (id: string) => PROPERTY_KINDS.find((k) => k.id === id);

/** Types d'appartement proposés (« Entrée coucher / Studio » puis 1 à 6 Chambres 1 Salon). */
export const APARTMENT_TYPES: { id: string; label: string; rooms: number }[] = [
  { id: 'studio', label: 'Entrée coucher / Studio', rooms: 0 },
  ...[1, 2, 3, 4, 5, 6].map((n) => ({ id: `${n}ch`, label: `${n} ${n === 1 ? 'Chambre' : 'Chambres'} 1 Salon`, rooms: n })),
];

export interface Category {
  id: string;
  kind: string;      // id de type d'appartement, ou 'house' | 'premises'
  label: string;     // « 1 Chambre 1 Salon »
  rooms: number | null;
  count: number;     // nombre de logements de la catégorie
  rent: string;      // loyer (chiffres bruts)
  charges: string;   // charges (chiffres bruts)
  dueDay: string;    // jour d'encaissement du loyer (1-31), 5 par défaut
}

export const unitPrice = (c: Pick<Category, 'rent' | 'charges'>) => (Number(c.rent) || 0) + (Number(c.charges) || 0);
export const categoryTotal = (c: Category) => unitPrice(c) * (c.count || 0);
export const totalUnits = (cs: Category[]) => cs.reduce((a, c) => a + (c.count || 0), 0);
export const totalMonthly = (cs: Category[]) => cs.reduce((a, c) => a + categoryTotal(c), 0);

export interface PropertyDraft {
  kind: KindId | '';
  apartmentCount: string;      // « Combien d'appartements ? »
  categories: Category[];      // appartements : plusieurs ; autres types : une seule, créée automatiquement
  rooms: string;               // chambres (maison, villa, entrée personnelle) ou pièces (local)
  rent: string;                // loyer mensuel (hors appartement)
  charges: string;
  dueDay: string;              // jour d'encaissement (hors appartement)
  country: string;
  city: string;
  neighborhood: string;
  street: string;
  occupied: boolean | null;
  occupiedUnits: string;
}

export const emptyDraft = (country = 'Bénin', city = ''): PropertyDraft => ({
  kind: '', apartmentCount: '', categories: [], rooms: '', rent: '', charges: '', dueDay: '5',
  country, city, neighborhood: '', street: '', occupied: null, occupiedUnits: '',
});

const newId = () => Math.random().toString(36).slice(2, 10);

/** Catégorie automatique des types « maison », « local ». */
export function singleCategory(d: PropertyDraft): Category | null {
  const kind = kindOf(d.kind);
  if (!kind || kind.group === 'apartment') return null;
  const n = Number(d.rooms) || 0;
  const rent = d.rent, charges = d.charges;
  let label: string;
  if (kind.group === 'house') label = `${kind.label} de ${n || '…'} Chambre${n > 1 ? 's' : ''} 1 Salon`;
  else label = `${kind.label} de ${n || '…'} pièce${n > 1 ? 's' : ''}`;
  return { id: 'single', kind: kind.group, label, rooms: n || null, count: 1, rent, charges, dueDay: d.dueDay || '5' };
}

/** Catégories finales du brouillon (celles saisies pour un appartement, la catégorie automatique sinon). */
export function draftCategories(d: PropertyDraft): Category[] {
  const kind = kindOf(d.kind);
  if (!kind) return [];
  if (kind.group === 'apartment') return d.categories;
  const c = singleCategory(d);
  return c && Number(d.rooms) > 0 && Number(d.rent) > 0 ? [c] : [];
}

export const dayOf = (v: string) => Math.max(1, Math.min(31, Math.round(Number(v)) || 5));
export const newCategory = (partial: Omit<Category, 'id'>): Category => ({ id: newId(), ...partial });

/** Messages à corriger pour le type et la description (étape « Présentons votre bien »). */
export function describeErrors(d: PropertyDraft): string | null {
  const kind = kindOf(d.kind);
  if (!kind) return 'Choisissez le type de bien.';
  if (kind.group === 'apartment') {
    const n = Number(d.apartmentCount);
    if (!(n >= 1)) return "Indiquez le nombre d'appartements.";
    if (!d.categories.length) return 'Ajoutez au moins une catégorie (type, nombre, loyer).';
    if (totalUnits(d.categories) !== n) return `Le total des catégories (${totalUnits(d.categories)}) doit correspondre aux ${n} appartements.`;
    return null;
  }
  if (!(Number(d.rooms) >= 1)) return kind.group === 'house' ? 'Indiquez le nombre de chambres.' : 'Indiquez le nombre de pièces.';
  if (!(Number(d.rent) > 0)) return 'Indiquez le loyer mensuel.';
  return null;
}

export function locationErrors(d: PropertyDraft): string | null {
  if (!d.city.trim()) return 'Indiquez la ville.';
  if (!d.neighborhood.trim()) return 'Indiquez le quartier.';
  if (d.occupied === null) return 'Dites-nous si le bien est occupé aujourd\'hui.';
  const units = totalUnits(draftCategories(d));
  if (d.occupied && d.occupiedUnits !== '' && Number(d.occupiedUnits) > units) return `Le nombre de logements occupés dépasse ${units}.`;
  return null;
}

export function draftTitle(d: PropertyDraft): string {
  const kind = kindOf(d.kind);
  const where = d.neighborhood.trim() || d.city.trim();
  if (!kind) return 'Votre bien';
  if (kind.group === 'apartment') {
    const n = Number(d.apartmentCount) || totalUnits(d.categories);
    return `${n || ''} appartement${n > 1 ? 's' : ''}${where ? ` · ${where}` : ''}`.trim();
  }
  const cat = singleCategory(d);
  return `${cat?.label || kind.label}${where ? ` · ${where}` : ''}`;
}

export const WISHES = [
  'Suivi simple de mes biens et locataires',
  'Transparence totale sur mes revenus et une vue 360° sur la gestion',
  'Rappels automatiques de paiement',
  'Génération automatique des quittances, devis...',
  'Suivi des finances : encaissement, charges, dépenses...',
];
export const CURRENT_USAGES = [
  { id: 'housing', label: 'Habitation' }, { id: 'office', label: 'Bureau' }, { id: 'shop', label: 'Commerce' },
  { id: 'mixed', label: 'Mixte' }, { id: 'other', label: 'Autre' },
];
export const MANAGEMENT_RATINGS = [
  { id: 'very_satisfied', emoji: '😍', label: 'Très satisfait' }, { id: 'satisfied', emoji: '🙂', label: 'Satisfait' },
  { id: 'unsatisfied', emoji: '😕', label: 'Peu satisfait' }, { id: 'not_satisfied', emoji: '😞', label: 'Pas satisfait' },
  { id: 'disappointed', emoji: '😡', label: 'Déçu' },
];
