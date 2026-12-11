export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export const monthLabel = (period: string) => {
  const [y, m] = period.split('-').map(Number);
  return `${MOIS[(m || 1) - 1]} ${y}`;
};

export const currentPeriod = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
};

/** Tous les mois (AAAA-MM) depuis la date d'entrée jusqu'au mois en cours : le calendrier rétroactif. */
export function monthsSince(startDate: string): string[] {
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return [currentPeriod()];
  const now = new Date();
  let y = start.getFullYear(), m = start.getMonth();
  const out: string[] = [];
  let guard = 0;
  while ((y < now.getFullYear() || (y === now.getFullYear() && m <= now.getMonth())) && guard++ < 240) {
    out.push(`${y}-${String(m + 1).padStart(2, '0')}`);
    m++; if (m > 11) { m = 0; y++; }
  }
  return out.length ? out : [currentPeriod()];
}

export const PAYMENT_KINDS = [
  { value: 'rent', label: 'Loyer' },
  { value: 'electricity', label: "Facture d'électricité" },
  { value: 'water', label: "Facture d'eau" },
  { value: 'other', label: 'Autre' },
] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number]['value'];

export const kindLabel = (kind: string, label?: string | null) =>
  kind === 'other' ? (label?.trim() || 'Autre paiement') : (PAYMENT_KINDS.find((k) => k.value === kind)?.label || 'Loyer');

export const fcfa = (n: number) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')} FCFA`;

export const METHOD_LABELS: Record<string, string> = {
  especes: 'Espèces', momo: 'Mobile Money', virement: 'Virement bancaire', cheque: 'Chèque', fedapay: 'Paiement en ligne (FedaPay)',
};
export const methodLabel = (m?: string | null) => (m ? METHOD_LABELS[m] || m : '—');
