import type { PropertyType, UsageCategory, PropertyCondition } from '../types';

export const USAGE_CATEGORIES: { id: UsageCategory; label: string; hint: string }[] = [
  { id: 'residential', label: 'Habitation', hint: 'Logement, chambre, villa' },
  { id: 'professional', label: 'Bureau', hint: 'Bureau, hall, cabinet' },
  { id: 'commercial', label: 'Commercial', hint: 'Boutique, magasin, restaurant' },
  { id: 'special', label: 'Spécial', hint: 'Immeuble, salle, terrain, rooftop' },
];

/** Liste unique des types de bien. `usage` = usage proposé par défaut quand on coche ce type. */
export const PROPERTY_TYPES: { type: PropertyType; usage: UsageCategory }[] = [
  { type: 'Entrée coucher', usage: 'residential' },
  { type: 'Entrée personnelle', usage: 'residential' },
  { type: 'Chambre & Salon', usage: 'residential' },
  { type: 'Studio', usage: 'residential' },
  { type: 'Appartement', usage: 'residential' },
  { type: 'Maison personnelle', usage: 'residential' },
  { type: 'Villa', usage: 'residential' },
  { type: 'Bureau', usage: 'professional' },
  { type: 'Hall', usage: 'professional' },
  { type: 'Boutique', usage: 'commercial' },
  { type: 'Magasin / Entrepôt', usage: 'commercial' },
  { type: 'Bar / Restaurant', usage: 'commercial' },
  { type: 'Immeuble', usage: 'special' },
  { type: 'Salle de fête', usage: 'special' },
  { type: 'Terrain', usage: 'special' },
  { type: 'Espace publicitaire', usage: 'special' },
  { type: 'Rooftop', usage: 'special' },
];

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
];

export const REFERRAL_RE = /[^A-Za-z0-9]/g;
export function cleanReferralCode(v: string): string {
  return v.replace(REFERRAL_RE, '').toUpperCase().slice(0, 20);
}
