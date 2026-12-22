/** Un paiement est « payé » qu'il vienne du formulaire (completed), de Piloth (received) ou d'un import (paid). */
export const PAID_STATUSES = ['completed', 'received', 'paid'];
export const isPaidStatus = (s: unknown): boolean => PAID_STATUSES.includes(String(s));
