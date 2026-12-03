import type { PropertyType, UsageCategory } from '../types';

export const USAGE_CATEGORIES: { id: UsageCategory; label: string; hint: string }[] = [
  { id: 'residential', label: 'Résidentiel', hint: 'Logement, chambre, villa' },
  { id: 'professional', label: 'Professionnel', hint: 'Bureau, cabinet' },
  { id: 'commercial', label: 'Commercial', hint: 'Boutique, magasin, restaurant' },
  { id: 'special', label: 'Spécial', hint: 'Immeuble, salle, terrain, rooftop' },
];

export const PROPERTY_TYPES: { type: PropertyType; usage: UsageCategory }[] = [
  { type: 'Chambre seule', usage: 'residential' },
  { type: 'Chambre & Salon', usage: 'residential' },
  { type: 'Entrée personnelle', usage: 'residential' },
  { type: 'Studio', usage: 'residential' },
  { type: 'Appartement', usage: 'residential' },
  { type: 'Maison', usage: 'residential' },
  { type: 'Villa', usage: 'residential' },
  { type: 'Colocation', usage: 'residential' },
  { type: 'Bureau', usage: 'professional' },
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
  if (type === 'Bureau / Commerce') return 'commercial';
  return PROPERTY_TYPES.find((p) => p.type === type)?.usage ?? 'residential';
}

export const AMENITIES = [
  'Piscine', 'Climatisation', 'Jardin', 'Parking', 'Garage', 'Terrasse', 'Balcon',
  'Meublé', 'Chauffe-eau', 'Forage', 'Groupe électrogène', 'Sécurité / gardien',
];

export const REFERRAL_RE = /[^A-Za-z0-9]/g;
export function cleanReferralCode(v: string): string {
  return v.replace(REFERRAL_RE, '').toUpperCase().slice(0, 20);
}
