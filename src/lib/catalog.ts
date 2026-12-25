import type { PropertyType, UsageCategory, PropertyCondition } from '../types';

export const USAGE_CATEGORIES: { id: UsageCategory; label: string; hint: string }[] = [
  { id: 'residential', label: 'Habitation', hint: 'Logement, chambre, villa' },
  { id: 'professional', label: 'Bureau', hint: 'Bureau, hall, cabinet' },
  { id: 'commercial', label: 'Commercial', hint: 'Boutique, magasin, restaurant' },
  { id: 'special', label: 'Spécial', hint: 'Église, etc.' },
];

/** Liste unique des types de bien. `usage` = usage proposé par défaut quand on coche ce type. */
export const PROPERTY_TYPES: { type: PropertyType; usage: UsageCategory }[] = [
  { type: 'Entrée coucher', usage: 'residential' },
  { type: 'Entrée personnelle', usage: 'residential' },
  { type: 'Studio', usage: 'residential' },
  { type: 'Appartement', usage: 'residential' },
  { type: 'Maison personnelle', usage: 'residential' },
  { type: 'Villa', usage: 'residential' },
  { type: 'Bureau', usage: 'professional' },
  { type: 'Hall', usage: 'professional' },
  { type: 'Boutique', usage: 'commercial' },
  { type: 'Magasin / Entrepôt', usage: 'commercial' },
  { type: 'Bar / Restaurant', usage: 'commercial' },
  { type: 'Immeuble', usage: 'residential' },
  { type: 'Salle de fête', usage: 'commercial' },
  { type: 'Terrain', usage: 'commercial' },
  { type: 'Espace publicitaire', usage: 'commercial' },
  { type: 'Rooftop', usage: 'commercial' },
  { type: 'Autres', usage: 'special' },
];

export const PROPERTY_TYPE_FILTERS: { value: string; label: string; types: PropertyType[] }[] = [
  { value: 'Appartement', label: 'Appartement', types: ['Appartement', 'Chambre & Salon'] },
  { value: 'Maison personnelle', label: 'Maison', types: ['Maison personnelle'] },
  { value: 'Entrée personnelle', label: 'Entrée personnelle', types: ['Entrée personnelle'] },
  { value: 'Bureau / Hall', label: 'Bureau / Hall', types: ['Bureau', 'Hall'] },
  { value: 'Villa', label: 'Villa', types: ['Villa'] },
  { value: 'Boutique', label: 'Boutique', types: ['Boutique'] },
  { value: 'Studio', label: 'Studio', types: ['Studio'] },
  { value: 'Magasin / Entrepôt', label: 'Magasin / Entrepôt', types: ['Magasin / Entrepôt'] },
  { value: 'Bar / Resto', label: 'Bar / Resto', types: ['Bar / Restaurant'] },
  { value: 'Immeuble', label: 'Immeuble', types: ['Immeuble'] },
  { value: 'Salle de fête / Conf', label: 'Salle de fête / Conf', types: ['Salle de fête'] },
  { value: 'Terrain / Parcelle', label: 'Terrain / Parcelle', types: ['Terrain'] },
  { value: 'Espace pub', label: 'Espace pub', types: ['Espace publicitaire'] },
  { value: 'Entrée coucher', label: 'Entrée coucher', types: ['Entrée coucher'] },
  { value: 'Rooftop', label: 'Rooftop', types: ['Rooftop'] },
];

export function propertyTypeFilterValues(value: string): string[] {
  return PROPERTY_TYPE_FILTERS.find((filter) => filter.value === value)?.types ?? [value];
}

export const METER_AVAILABILITY_OPTIONS = [
  { value: 'personal_meter', label: 'Compteur personnel' },
  { value: 'submeter', label: 'Décompteur' },
  { value: 'not_available', label: 'Pas de compteur' },
  { value: 'not_applicable', label: 'Non concerné' },
] as const;

export const EQUIPMENT_AVAILABILITY_OPTIONS = [
  { value: 'available', label: 'Disponible' },
  { value: 'planned', label: 'Prévu' },
  { value: 'unavailable', label: 'Non disponible' },
  { value: 'not_applicable', label: 'Non concerné' },
] as const;

export const PROPERTY_ACCESSIBILITY_OPTIONS = [
  { value: 'tarred_road', label: 'Au bord du goudron' },
  { value: 'paved_road', label: 'Au bord des pavés' },
  { value: 'main_road', label: 'Au bord d’une grande voie' },
  { value: 'very_accessible', label: 'Très accessible' },
  { value: 'accessible', label: 'Accessible' },
] as const;

/** Ancienne valeur regroupée, conservée pour l'affichage des annonces existantes. */
export const LEGACY_ACCESSIBILITY_LABELS: Record<string, string> = { roadside: 'Au bord des pavés, du goudron ou d’une grande voie' };

export function usageOf(type: string): UsageCategory {
  return PROPERTY_TYPES.find((p) => p.type === type)?.usage ?? 'residential';
}

export const PROPERTY_CONDITIONS: { id: PropertyCondition; label: string }[] = [
  { id: 'new_build', label: 'Nouvelle construction' },
  { id: 'recent_build', label: 'Récente construction' },
  { id: 'renovated', label: 'Rénové' },
  { id: 'good', label: 'Bon état' },
];

export function conditionLabel(c?: string | null): string {
  return PROPERTY_CONDITIONS.find((x) => x.id === c)?.label ?? '';
}

/** Types d'un bien (ancienne annonce à type unique comprise). */
export function typesOf(p: { type?: string; types?: string[] | null }): string[] {
  return p.types && p.types.length > 0 ? p.types : p.type ? [p.type] : [];
}

/** Usages d'un bien (ancienne annonce à usage unique comprise). */
export function usagesOf(p: { type?: string; usage_category?: UsageCategory; usage_categories?: UsageCategory[] | null }): UsageCategory[] {
  if (p.usage_categories && p.usage_categories.length > 0) return p.usage_categories;
  return [p.usage_category ?? usageOf(p.type || '')];
}

export const AMENITIES = [
  'Piscine', 'Climatisation', 'Jardin', 'Parking', 'Garage', 'Terrasse', 'Balcon',
  'Arrière-cour', 'Meublé', 'Chauffe-eau', 'Forage', 'Groupe électrogène', 'Sécurité / gardien',
  'Débarras', 'Studio', 'Magasin', 'Boyerie',
];

export const REFERRAL_RE = /[^A-Za-z0-9]/g;
export function cleanReferralCode(v: string): string {
  return v.replace(REFERRAL_RE, '').toUpperCase().slice(0, 20);
}

/** Espaces par groupes de 3 chiffres : 1100000 -> « 1 100 000 ». */
export function formatThousands(v: string | number | null | undefined): string {
  const digits = String(v ?? '').replace(/\D/g, '');
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
export function parseThousands(v: string): string {
  return v.replace(/\D/g, '');
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n > 1 ? many : one}`;

/** « 3 chambres · 1 salon · 4 pièces » (seulement ce qui est renseigné). */
export function roomsSummary(p: { bedrooms?: number | null; living_rooms?: number | null; rooms?: number | null }): string[] {
  const out: string[] = [];
  if (p.bedrooms && p.bedrooms > 0) out.push(plural(p.bedrooms, 'chambre'));
  if (p.living_rooms && p.living_rooms > 0) out.push(plural(p.living_rooms, 'salon'));
  if (p.rooms && p.rooms > 0) out.push(plural(p.rooms, 'pièce'));
  return out;
}

const months = (n: number) => `${n} mois`;

/** Conditions d'entrée renseignées : caution, avance, commission, caution eau & électricité. */
export function entryConditions(p: {
  deposit_months?: number | null; advance_months?: number | null; commission_months?: number | null; utilities_deposit?: number | null;
}, fmtMoney?: (n: number) => string): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  if (p.deposit_months && Number(p.deposit_months) > 0) out.push({ label: 'Caution', value: months(Number(p.deposit_months)) });
  if (p.advance_months && Number(p.advance_months) > 0) out.push({ label: 'Avance', value: months(Number(p.advance_months)) });
  if (p.commission_months && Number(p.commission_months) > 0) out.push({ label: 'Commission', value: months(Number(p.commission_months)) });
  if (p.utilities_deposit && Number(p.utilities_deposit) > 0) {
    const n = Number(p.utilities_deposit);
    out.push({ label: 'Caution eau & électricité', value: fmtMoney ? fmtMoney(n) : `${formatThousands(n)} FCFA` });
  }
  return out;
}
