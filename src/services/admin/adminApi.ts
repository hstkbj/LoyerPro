import { getSupabase } from '../supabase/client';

/** Appel authentifié vers nos routes serveur /api/admin/* (jeton de session Supabase). */
export async function adminFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const supabase = getSupabase();
  const { data } = (await supabase?.auth.getSession()) || { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) throw new Error('Session expirée : reconnectez-vous.');
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}), Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* réponse non JSON */ }
  if (!res.ok) throw new Error(json?.error || `Erreur ${res.status}`);
  return json as T;
}

export async function adminDownload(path: string, fallbackName: string) {
  const supabase = getSupabase();
  const { data } = (await supabase?.auth.getSession()) || { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) throw new Error('Session expirée : reconnectez-vous.');
  const res = await fetch(path, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const j = await res.json().catch(() => null);
    throw new Error(j?.error || `Erreur ${res.status}`);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
