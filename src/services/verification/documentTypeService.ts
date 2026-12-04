import { getSupabase } from '../supabase/client';

export interface DocumentType {
  id: string;
  label: string;
  description?: string | null;
  applies_to: 'owner' | 'agency' | 'both';
  required: boolean;
  active: boolean;
  sort_order: number;
}

/** Valeurs utilisées tant que la table n'existe pas ou que Supabase n'est pas joignable. */
export const DEFAULT_DOCUMENT_TYPES: DocumentType[] = [
  { id: 'default-id', label: "Pièce d'identité (CNI ou passeport)", description: 'Recto-verso lisible, en cours de validité', applies_to: 'both', required: true, active: true, sort_order: 1 },
  { id: 'default-rccm', label: 'Registre du commerce (RCCM)', description: 'Obligatoire pour une agence', applies_to: 'agency', required: true, active: true, sort_order: 2 },
];

export function typesFor(types: DocumentType[], role: string): DocumentType[] {
  const kind = role === 'agency' ? 'agency' : 'owner';
  return types.filter((t) => t.active && (t.applies_to === 'both' || t.applies_to === kind)).sort((a, b) => a.sort_order - b.sort_order);
}

export const documentTypeService = {
  /** Types actifs, lisibles publiquement (formulaire d'inscription). */
  async listActive(): Promise<DocumentType[]> {
    const supabase = getSupabase();
    if (!supabase) return DEFAULT_DOCUMENT_TYPES;
    const { data, error } = await supabase
      .from('verification_document_types')
      .select('*')
      .eq('active', true)
      .order('sort_order');
    if (error || !data || data.length === 0) return DEFAULT_DOCUMENT_TYPES;
    return data as DocumentType[];
  },
  async listAll(): Promise<DocumentType[]> {
    const supabase = getSupabase();
    if (!supabase) return [];
    const { data, error } = await supabase.from('verification_document_types').select('*').order('sort_order');
    if (error) throw error;
    return (data || []) as DocumentType[];
  },
  async save(t: Partial<DocumentType> & { label: string }): Promise<void> {
    const supabase = getSupabase();
    if (!supabase) throw new Error('Base de données non configurée.');
    const row = {
      label: t.label.trim(),
      description: t.description?.trim() || null,
      applies_to: t.applies_to ?? 'both',
      required: t.required ?? true,
      active: t.active ?? true,
      sort_order: t.sort_order ?? 0,
    };
    const { error } = t.id
      ? await supabase.from('verification_document_types').update(row).eq('id', t.id)
      : await supabase.from('verification_document_types').insert(row);
    if (error) throw error;
  },
  async remove(id: string): Promise<void> {
    const supabase = getSupabase();
    if (!supabase) return;
    const { error } = await supabase.from('verification_document_types').delete().eq('id', id);
    if (error) throw error;
  },
};
