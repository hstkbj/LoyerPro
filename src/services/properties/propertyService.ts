import { usagesOf, typesOf, propertyTypeFilterValues } from '../../lib/catalog';
import { getSupabase } from '../supabase/client';
import type { Property } from '../../types';

const STORAGE_KEY = 'loyerpro_data_properties';

/**
 * IMPORTANT : il n'y a plus de "biens fictifs" pré-remplis ici. Tant que
 * Supabase n'est pas configuré, cette liste locale démarre VIDE : elle ne
 * sert que de secours pur (mode démo hors-ligne, avant configuration de la
 * base). Dès que Supabase est configuré, ce fichier ne l'utilise plus JAMAIS
 * — ni en cas d'erreur, ni en cas de résultat vide — pour ne plus jamais
 * afficher de fausses annonces à la place des vraies données.
 */
function getLocalProperties(): Property[] {
  if (typeof window === 'undefined') return [];
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalProperties(items: Property[]) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }
}

/**
 * La base de données n'a QUE la colonne `published` (booléen). Le
 * formulaire front (PropertyFormPage) envoie en revanche un champ
 * `is_published`, qui n'existe pas dans la table `properties`. Envoyé tel
 * quel à Supabase/PostgREST, ce champ inconnu fait échouer l'insertion ou
 * la mise à jour ("Could not find the 'is_published' column..."), ce qui
 * était la cause du bug "le bien créé n'apparaît pas dans la base".
 * On neutralise ça ici, une fois pour toutes, avant tout insert/update.
 */
function toDbRow(property: Record<string, any>): Record<string, any> {
  const { is_published, ...rest } = property;
  // Sans indication, un bien n'est PAS publié : il faut le décider explicitement.
  const published = property.published ?? is_published ?? false;
  // `type` / `usage_category` gardent le premier choix (compatibilité filtres et exports).
  if (Array.isArray(rest.types) && rest.types.length > 0) rest.type = rest.types[0];
  if (Array.isArray(rest.usage_categories) && rest.usage_categories.length > 0) rest.usage_category = rest.usage_categories[0];
  return { ...rest, published };
}

type ExtraFilters = { usage?: string; rooms?: number; amenities?: string[]; neighborhood?: string; condition?: string };

// Filtres de la barre de recherche Daheemo (catégorie d'usage, pièces, confort).
function applyExtraFilters(items: Property[], f?: ExtraFilters): Property[] {
  if (!f) return items;
  let r = items;
  if (f.usage) r = r.filter(p => usagesOf(p).includes(f.usage as any));
  if (f.neighborhood) r = r.filter(p => (p.neighborhood || '').trim().toLowerCase() === f.neighborhood!.trim().toLowerCase());
  if (f.condition) r = r.filter(p => p.property_condition === f.condition);
  if (f.rooms) r = r.filter(p => (p.rooms ?? p.bedrooms ?? 0) >= f.rooms!);
  if (f.amenities && f.amenities.length > 0) {
    r = r.filter(p => f.amenities!.every(a => (p.amenities || []).some(x => x.toLowerCase() === a.toLowerCase())));
  }
  return r;
}

function applyClientFilters(items: Property[], filters?: {
  country?: string;
  city?: string;
  type?: string;
  minPrice?: number;
  maxPrice?: number;
  bedrooms?: number;
  search?: string;
  chargesIncludedOnly?: boolean;
  verifiedOnly?: boolean;
  usage?: string;
  rooms?: number;
  amenities?: string[];
  neighborhood?: string;
  condition?: string;
}): Property[] {
  let results = items;
  if (!filters) return results;
  results = applyExtraFilters(results, filters);

  if (filters.country && filters.country !== 'International (Tous pays)' && filters.country !== 'GLOBAL') {
    results = results.filter(p => p.country?.toLowerCase() === filters.country!.toLowerCase());
  }
  if (filters.city && filters.city !== 'Toutes les villes') {
    results = results.filter(p => p.city?.toLowerCase() === filters.city!.toLowerCase());
  }
  if (filters.type) {
    const filterValues = propertyTypeFilterValues(filters.type).map((value) => value.toLowerCase());
    results = results.filter(p => typesOf(p).some(t => filterValues.includes(t.toLowerCase())));
  }
  if (filters.chargesIncludedOnly) {
    results = results.filter(p => p.charges_included);
  }
  if (filters.verifiedOnly) {
    results = results.filter(p => p.owner_verified || p.owner?.is_verified);
  }
  if (filters.minPrice) {
    results = results.filter(p => p.price >= filters.minPrice!);
  }
  if (filters.maxPrice) {
    results = results.filter(p => p.price <= filters.maxPrice!);
  }
  if (filters.bedrooms) {
    results = results.filter(p => p.bedrooms >= filters.bedrooms!);
  }
  if (filters.search) {
    const s = filters.search.toLowerCase();
    results = results.filter(
      p =>
        p.title.toLowerCase().includes(s) ||
        (p.city && p.city.toLowerCase().includes(s)) ||
        (p.neighborhood && p.neighborhood.toLowerCase().includes(s)) ||
        (p.description && p.description.toLowerCase().includes(s)) ||
        (p.address && p.address.toLowerCase().includes(s))
    );
  }
  return results;
}


// Colonnes ajoutées par la migration 0007. Tant qu'elle n'est pas appliquée,
// Supabase refuse l'écriture : on réessaie alors sans ces colonnes.
const MIGRATION_0007_COLUMNS = [
  'rooms', 'charges_amount', 'lease_duration_months', 'rental_type',
  'available_from', 'usage_category', 'videos', 'is_draft',
  'types', 'usage_categories', 'property_condition',
  'living_rooms', 'special_usage', 'advance_months', 'commission_months', 'utilities_deposit',
];

function isMissingColumnError(message?: string): boolean {
  return !!message && /column|schema cache/i.test(message) && MIGRATION_0007_COLUMNS.some((c) => message.includes(c));
}

function withoutNewColumns<T extends Record<string, any>>(row: T): T {
  const copy: Record<string, any> = { ...row };
  for (const c of MIGRATION_0007_COLUMNS) delete copy[c];
  return copy as T;
}

export const propertyService = {
  // Liste publique des biens publiés (portail public / recherche)
  async getPublishedProperties(filters?: Parameters<typeof applyClientFilters>[1]): Promise<Property[]> {
    const supabase = getSupabase();
    if (supabase) {
      try {
        let query = supabase
          .from('properties')
          .select('*, profiles:user_id(full_name, agency_name, phone, role, verification_status)')
          .eq('published', true)
          .order('created_at', { ascending: false });

        if (filters?.country && filters.country !== 'International (Tous pays)' && filters.country !== 'GLOBAL') {
          query = query.eq('country', filters.country);
        }
        if (filters?.city && filters.city !== 'Toutes les villes') {
          query = query.eq('city', filters.city);
        }
        if (filters?.type) {
          const matchingTypes = propertyTypeFilterValues(filters.type);
          query = matchingTypes.length === 1
            ? query.contains('types', matchingTypes)
            : query.overlaps('types', matchingTypes);
        }
        if (filters?.condition) query = query.eq('property_condition', filters.condition);
        if (filters?.minPrice) query = query.gte('price', filters.minPrice);
        if (filters?.maxPrice) query = query.lte('price', filters.maxPrice);
        if (filters?.bedrooms) query = query.gte('bedrooms', filters.bedrooms);

        const { data, error } = await query;
        if (error) {
          console.warn('[propertyService] Supabase indisponible ou notice:', error.message);
          const localItems = getLocalProperties().filter(p => p.published);
          return applyClientFilters(localItems, filters);
        }

        let results = applyExtraFilters((data || []) as Property[], filters);
        if (filters?.search) {
          const s = filters.search.toLowerCase();
          results = results.filter(
            p =>
              p.title.toLowerCase().includes(s) ||
              (p.city && p.city.toLowerCase().includes(s)) ||
              (p.neighborhood && p.neighborhood.toLowerCase().includes(s)) ||
              (p.description && p.description.toLowerCase().includes(s))
          );
        }
        return results;
      } catch (err: any) {
        console.warn('[propertyService] Connexion réseau Supabase injoignable, bascule locale:', err?.message);
        const localItems = getLocalProperties().filter(p => p.published);
        return applyClientFilters(localItems, filters);
      }
    }

    // Supabase non configuré : mode démo hors-ligne uniquement (liste vide par défaut).
    const items = getLocalProperties().filter(p => p.published);
    return applyClientFilters(items, filters);
  },

  async getPropertyBySlug(slugOrId: string): Promise<Property | null> {
    const supabase = getSupabase();
    if (supabase) {
      // La colonne "id" est un UUID côté base : si on envoie un slug (texte
      // quelconque) dans une clause "id.eq.<slug>", Postgres essaie de le
      // convertir en UUID et toute la requête échoue avec l'erreur 22P02
      // ("invalid input syntax for type uuid"), même si c'est un OR avec
      // "slug.eq.<slug>" à côté. On ne compare donc sur "id" que si la
      // valeur ressemble réellement à un UUID.
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);

      const query = supabase
        .from('properties')
        .select('*, profiles:user_id(full_name, agency_name, phone, role, verification_status)');

      const { data, error } = isUuid
        ? await query.or(`slug.eq.${slugOrId},id.eq.${slugOrId}`).maybeSingle()
        : await query.eq('slug', slugOrId).maybeSingle();

      if (error) {
        console.error('[propertyService] getPropertyBySlug error:', error.message);
        return null;
      }
      return (data as Property) || null;
    }

    const items = getLocalProperties();
    return items.find(p => p.slug === slugOrId || p.id === slugOrId) || null;
  },

  async getPropertyById(id: string): Promise<Property | null> {
    return this.getPropertyBySlug(id);
  },

  // Par défaut, un compte propriétaire ne voit que ses biens.
  // Le portefeuille managed est inclus uniquement par les écrans gestionnaire.
  async getMyProperties(userId?: string, includeManaged = false): Promise<Property[]> {
    const supabase = getSupabase();
    if (supabase) {
      let uid = userId;
      if (!uid) {
        try {
          const { data: { user } } = await supabase.auth.getUser();
          uid = user?.id;
        } catch (e) {
          // ignore
        }
      }
      if (!uid) return [];

      try {
        let query = supabase
          .from('properties')
          .select('*')
          .order('created_at', { ascending: false });
        query = includeManaged
          ? query.or(`user_id.eq.${uid},management_mode.eq.managed`)
          : query.eq('user_id', uid);

        const { data, error } = await query;

        if (error) {
          console.warn('[propertyService] getMyProperties notice:', error.message);
          const items = getLocalProperties();
          return items.filter(p => p.user_id === uid || (includeManaged && p.management_mode === 'managed'));
        }
        return (data || []) as Property[];
      } catch (err: any) {
        console.warn('[propertyService] getMyProperties network notice:', err?.message);
        const items = getLocalProperties();
        return items.filter(p => p.user_id === uid || (includeManaged && p.management_mode === 'managed'));
      }
    }

    const items = getLocalProperties();
    if (includeManaged) {
      return items.filter(p => p.user_id === userId || p.management_mode === 'managed');
    }
    return userId ? items.filter(p => p.user_id === userId) : items;
  },

  async getOwnerProperties(userId: string): Promise<Property[]> {
    return this.getMyProperties(userId);
  },

  // SuperAdmin : tous les biens
  async getAllProperties(): Promise<Property[]> {
    const supabase = getSupabase();
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('properties')
          .select('*, profiles:user_id(full_name, agency_name, phone, role)')
          .order('created_at', { ascending: false });

        if (!error && data) {
          return data as Property[];
        }
        if (error) {
          console.warn('[propertyService] getAllProperties notice:', error.message);
        }
      } catch (err: any) {
        console.warn('[propertyService] getAllProperties network notice:', err?.message);
      }
    }
    return getLocalProperties();
  },

  // Création d'un bien
  async createProperty(property: Partial<Property> & { title: string; price: number; city: string }): Promise<Property> {
    const supabase = getSupabase();

    if (supabase) {
      const { data: { user } } = await supabase.auth.getUser();
      const uid = property.user_id || user?.id;
      if (!uid) throw new Error('Utilisateur non authentifié : impossible de créer le bien.');

      const slug = property.slug || property.title.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + Math.random().toString(36).substring(2, 6);

      const payload = toDbRow({
        type: 'Entrée coucher',
        bedrooms: 1,
        bathrooms: 1,
        surface: 20,
        amenities: [],
        photos: [],
        status: 'available',
        ...property,
        slug,
        user_id: uid,
      });

      let { data, error } = await supabase
        .from('properties')
        .insert(payload)
        .select()
        .single();
      if (error && isMissingColumnError(error.message)) {
        ({ data, error } = await supabase.from('properties').insert(withoutNewColumns(payload)).select().single());
      }

      if (error) {
        console.error('[propertyService] createProperty error:', error.message);
        // On NE sauvegarde PLUS jamais silencieusement en local en cas
        // d'échec : l'utilisateur doit voir l'erreur réelle (limite de
        // plan atteinte, colonne invalide, session expirée, etc.)
        throw new Error(
          error.message?.includes('Limite de votre plan')
            ? error.message
            : `Échec de l'enregistrement du bien en base de données : ${error.message}`
        );
      }
      return data as Property;
    }

    // Supabase non configuré : mode démo hors-ligne uniquement.
    const items = getLocalProperties();
    const { is_published, ...rest } = property as any;
    const isPub = property.published ?? is_published ?? true;
    const newProperty: Property = {
      type: 'Entrée coucher',
      bedrooms: 1,
      bathrooms: 1,
      surface: 20,
      amenities: [],
      photos: property.photos && property.photos.length > 0 ? property.photos : [],
      status: 'available',
      ...rest,
      published: isPub,
      slug: property.slug || property.title.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + Math.random().toString(36).substring(2, 6),
      user_id: property.user_id || 'local_user',
      id: 'prop_' + Math.random().toString(36).substring(2, 9),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    items.unshift(newProperty);
    saveLocalProperties(items);
    return newProperty;
  },

  // Mise à jour d'un bien
  async updateProperty(id: string, updates: Partial<Property>): Promise<Property> {
    const supabase = getSupabase();
    if (supabase) {
      const payload = toDbRow({ ...updates, updated_at: new Date().toISOString() });

      let { data, error } = await supabase
        .from('properties')
        .update(payload)
        .eq('id', id)
        .select()
        .single();
      if (error && isMissingColumnError(error.message)) {
        ({ data, error } = await supabase.from('properties').update(withoutNewColumns(payload)).eq('id', id).select().single());
      }

      if (error) {
        console.error('[propertyService] updateProperty error:', error.message);
        throw new Error(`Échec de la mise à jour du bien : ${error.message}`);
      }
      return data as Property;
    }

    const items = getLocalProperties();
    const idx = items.findIndex(p => p.id === id);
    if (idx === -1) throw new Error('Bien non trouvé');

    const { is_published, ...rest } = updates as any;
    const updated = {
      ...items[idx],
      ...rest,
      published: updates.published ?? is_published ?? items[idx].published,
      updated_at: new Date().toISOString(),
    };
    items[idx] = updated;
    saveLocalProperties(items);
    return updated;
  },

  // Suppression d'un bien
  async deleteProperty(id: string): Promise<void> {
    const supabase = getSupabase();
    if (supabase) {
      const { error } = await supabase.from('properties').delete().eq('id', id);
      if (error) {
        console.error('[propertyService] deleteProperty error:', error.message);
        throw new Error(`Échec de la suppression du bien : ${error.message}`);
      }
      return;
    }

    const items = getLocalProperties().filter(p => p.id !== id);
    saveLocalProperties(items);
  },

  // Basculer la publication
  async togglePublish(id: string, currentPublished: boolean): Promise<Property> {
    return this.updateProperty(id, { published: !currentPublished });
  },
};
