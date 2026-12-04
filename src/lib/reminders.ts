import type { Contract, Payment } from '../types';

export type ReminderKind = 'upcoming' | 'due' | 'late';

export interface RentStatus {
  contract: Contract;
  period: string; // YYYY-MM
  dueDate: Date;
  daysLate: number; // > 0 : en retard
  daysUntil: number; // > 0 : à venir
  kind: ReminderKind | null; // null : payé
}

export const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

const PAID = ['completed', 'received', 'paid'];

/** Loyer du mois courant pour chaque bail actif : payé, à venir, échu ou en retard. */
export function computeRentStatuses(
  contracts: Contract[],
  payments: Payment[],
  upcomingWindowDays: number,
  today: Date = new Date(),
): RentStatus[] {
  const period = monthKey(today);
  const day0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const out: RentStatus[] = [];
  for (const c of contracts) {
    if (c.status !== 'active') continue;
    if (new Date(c.start_date) > new Date(today.getFullYear(), today.getMonth() + 1, 0)) continue;
    if (c.end_date && new Date(c.end_date) < new Date(today.getFullYear(), today.getMonth(), 1)) continue;
    const dueDay = Math.min(c.payment_day ?? c.payment_due_day ?? 5, lastDay);
    const dueDate = new Date(today.getFullYear(), today.getMonth(), dueDay);
    const paid = payments.some(
      (p) => p.contract_id === c.id && String(p.period_month ?? p.month).slice(0, 7) === period && PAID.includes(String(p.status)),
    );
    const diff = Math.round((dueDate.getTime() - day0.getTime()) / 86400000);
    let kind: ReminderKind | null = null;
    if (!paid) {
      if (diff < 0) kind = 'late';
      else if (diff === 0) kind = 'due';
      else if (diff <= upcomingWindowDays) kind = 'upcoming';
    }
    out.push({ contract: c, period, dueDate, daysLate: diff < 0 ? -diff : 0, daysUntil: diff > 0 ? diff : 0, kind: paid ? null : kind });
  }
  return out;
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function reminderMessage(opts: {
  tenantName: string;
  ownerName: string;
  amount: string;
  dueDate: Date;
  kind: ReminderKind;
  daysLate: number;
  propertyTitle?: string;
}): string {
  const mois = `${MONTHS[opts.dueDate.getMonth()]} ${opts.dueDate.getFullYear()}`;
  const date = opts.dueDate.toLocaleDateString('fr-FR');
  const hello = `Bonjour ${opts.tenantName},`;
  const bien = opts.propertyTitle ? ` (${opts.propertyTitle})` : '';
  const sign = `\nMerci, ${opts.ownerName}`;
  if (opts.kind === 'late') {
    return `${hello}\nSauf erreur de ma part, le loyer de ${mois}${bien}, soit ${opts.amount}, prévu le ${date}, n'est pas encore réglé (${opts.daysLate} jour${opts.daysLate > 1 ? 's' : ''} de retard). Pouvez-vous le régler dès que possible ou me dire quand vous le ferez ?${sign}`;
  }
  if (opts.kind === 'due') {
    return `${hello}\nPetit rappel : le loyer de ${mois}${bien}, soit ${opts.amount}, est à régler aujourd'hui.${sign}`;
  }
  return `${hello}\nPetit rappel : le loyer de ${mois}${bien}, soit ${opts.amount}, est à régler pour le ${date}.${sign}`;
}

/** Numéro au format international sans « + » (Bénin par défaut : 8 chiffres ou 10 chiffres en 01…). */
export function phoneToInternational(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length === 8 || (d.length === 10 && d.startsWith('01'))) d = '229' + d;
  return d;
}

export const whatsappLink = (phone: string, text: string) => `https://wa.me/${phoneToInternational(phone)}?text=${encodeURIComponent(text)}`;
export const smsLink = (phone: string, text: string) => `sms:+${phoneToInternational(phone)}?body=${encodeURIComponent(text)}`;
