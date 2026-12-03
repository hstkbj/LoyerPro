import { getSupabase } from '../supabase/client';

const KEY = 'loyerpro_favorites';
const EVENT = 'daheemo:favorites-changed';

function read(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function write(ids: string[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    /* stockage indisponible */
  }
  window.dispatchEvent(new Event(EVENT));
}

/**
 * Favoris : stockés dans le navigateur pour tous les visiteurs, et copiés en base
 * (table "favorites") quand la personne est connectée. La copie est facultative :
 * si la table n'existe pas encore, l'erreur est ignorée.
 */
export const favoriteService = {
  EVENT,
  getIds: read,
  isFavorite(id: string) {
    return read().includes(id);
  },
  async toggle(id: string): Promise<boolean> {
    const ids = read();
    const on = !ids.includes(id);
    write(on ? [...ids, id] : ids.filter((x) => x !== id));
    try {
      const supabase = getSupabase();
      const { data } = (await supabase?.auth.getSession()) ?? { data: null };
      const uid = data?.session?.user.id;
      if (supabase && uid) {
        if (on) await supabase.from('favorites').upsert({ user_id: uid, property_id: id });
        else await supabase.from('favorites').delete().eq('user_id', uid).eq('property_id', id);
      }
    } catch {
      /* copie en base facultative */
    }
    return on;
  },
};
