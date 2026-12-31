import { getSupabase } from '../supabase/client';
import { adminFetch } from './adminApi';

const KEY = 'daheemo_impersonation';
export type Impersonation = { id: string | null; target: { id: string; name: string; role: string; email: string }; admin: { access_token: string; refresh_token: string } };

export const homeForRole = (role: string) => (role === 'gestionnaire' ? '/gestion' : role === 'agent' ? '/agent' : role === 'tenant' ? '/locataire' : '/dashboard');

export function getImpersonation(): Impersonation | null {
  try { const v = localStorage.getItem(KEY); return v ? (JSON.parse(v) as Impersonation) : null; } catch { return null; }
}

/** Entre dans le compte choisi : sauvegarde la session du super admin, puis ouvre celle du compte. */
export async function enterAccount(userId: string) {
  const sb = getSupabase(); if (!sb) throw new Error('Base de données non configurée.');
  if (getImpersonation()) throw new Error('Quittez d’abord le compte actuel.');
  const { data: { session } } = await sb.auth.getSession();
  if (!session) throw new Error('Session expirée : reconnectez-vous.');
  const r = await adminFetch<{ token_hash: string; id: string | null; target: Impersonation['target'] }>('/api/admin/impersonate/start', { method: 'POST', body: JSON.stringify({ user_id: userId }) });
  const saved: Impersonation = { id: r.id, target: r.target, admin: { access_token: session.access_token, refresh_token: session.refresh_token } };
  localStorage.setItem(KEY, JSON.stringify(saved));
  const { error } = await sb.auth.verifyOtp({ token_hash: r.token_hash, type: 'magiclink' });
  if (error) { localStorage.removeItem(KEY); throw new Error(`Entrée impossible : ${error.message}`); }
  window.location.assign(homeForRole(r.target.role)); // rechargement complet : l'application relit la session du compte
}

/** Retourne à la session du super admin. */
export async function leaveAccount() {
  const sb = getSupabase(); const imp = getImpersonation();
  localStorage.removeItem(KEY);
  if (!sb || !imp) { window.location.assign('/login'); return; }
  const { error } = await sb.auth.setSession({ access_token: imp.admin.access_token, refresh_token: imp.admin.refresh_token });
  if (error) { await sb.auth.signOut(); window.location.assign('/login'); return; }
  if (imp.id) await adminFetch('/api/admin/impersonate/end', { method: 'POST', body: JSON.stringify({ id: imp.id }) }).catch(() => null);
  window.location.assign('/superadmin/users');
}
