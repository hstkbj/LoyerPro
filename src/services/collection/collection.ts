import { getSupabase } from '../supabase/client';

type Row = { id: string; created_at: string };

function readLocal<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}
function writeLocal<T>(key: string, items: T[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    /* stockage indisponible */
  }
}

async function currentUserId(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

/**
 * Accès générique à une table du propriétaire. Utilise Supabase quand il est
 * configuré, sinon localStorage (même principe que les autres services).
 */
export function makeCollection<T extends Row>(table: string, storageKey: string) {
  return {
    async list(): Promise<T[]> {
      const supabase = getSupabase();
      if (supabase) {
        const { data, error } = await supabase.from(table).select('*').order('created_at', { ascending: false });
        if (error) throw error;
        return (data || []) as T[];
      }
      return readLocal<T>(storageKey);
    },
    async create(input: Omit<T, 'id' | 'created_at' | 'user_id'>): Promise<T> {
      const supabase = getSupabase();
      if (supabase) {
        const uid = await currentUserId();
        if (!uid) throw new Error('Connexion requise.');
        const { data, error } = await supabase.from(table).insert({ ...input, user_id: uid }).select('*').single();
        if (error) throw error;
        return data as T;
      }
      const item = {
        ...input,
        id: `${table.slice(0, 3)}_${Math.random().toString(36).slice(2, 10)}`,
        user_id: 'local',
        created_at: new Date().toISOString(),
      } as unknown as T;
      writeLocal(storageKey, [item, ...readLocal<T>(storageKey)]);
      return item;
    },
    async update(id: string, patch: Partial<T>): Promise<void> {
      const supabase = getSupabase();
      if (supabase) {
        const { error } = await supabase.from(table).update(patch as Record<string, unknown>).eq('id', id);
        if (error) throw error;
        return;
      }
      writeLocal(storageKey, readLocal<T>(storageKey).map((i) => (i.id === id ? { ...i, ...patch } : i)));
    },
    async remove(id: string): Promise<void> {
      const supabase = getSupabase();
      if (supabase) {
        const { error } = await supabase.from(table).delete().eq('id', id);
        if (error) throw error;
        return;
      }
      writeLocal(storageKey, readLocal<T>(storageKey).filter((i) => i.id !== id));
    },
  };
}
