import { Seo } from '../../components/seo/Seo';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { propertyService } from '../../services/properties/propertyService';
import type { Property } from '../../types';
import { PropertyCard } from '../../components/public/PropertyCard';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { USAGE_CATEGORIES, PROPERTY_TYPES, AMENITIES } from '../../lib/catalog';
import { favoriteService } from '../../services/favorites/favoriteService';
import { useGeo } from '../../contexts/GeoContext';
import {
  Search,
  SlidersHorizontal,
  RotateCcw,
  Home,
  ShieldCheck,
  Bed,
  Bath,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const PAGE_SIZE = 15;

export function PropertiesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentCurrency } = useGeo();

  const [properties, setProperties] = useState<Property[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [allNeighborhoods, setAllNeighborhoods] = useState<{ city: string; neighborhood: string }[]>([]);

  // Filters state initialized from URL search params or geo context
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [neighborhood, setNeighborhood] = useState(searchParams.get('neighborhood') || '');
  const [newBuildOnly, setNewBuildOnly] = useState(searchParams.get('condition') === 'new_build');
  const [type, setType] = useState(searchParams.get('type') || '');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [verifiedOnly, setVerifiedOnly] = useState(searchParams.get('verifiedOnly') === 'true');
  const [chargesIncluded, setChargesIncluded] = useState(false);
  const [usage, setUsage] = useState(searchParams.get('usage') || '');
  const [rooms, setRooms] = useState(searchParams.get('rooms') || '');
  const [amenities, setAmenities] = useState<string[]>(searchParams.getAll('amenity'));
  const [favoritesOnly, setFavoritesOnly] = useState(searchParams.get('favorites') === '1');

  // Villes et quartiers proposés = ceux des annonces réellement en ligne.
  useEffect(() => {
    propertyService.getPublishedProperties().then((list) => {
      const seen = new Set<string>();
      const out: { city: string; neighborhood: string }[] = [];
      for (const p of list) {
        const key = `${p.city}|${(p.neighborhood || '').trim().toLowerCase()}`;
        if (!seen.has(key)) { seen.add(key); out.push({ city: p.city, neighborhood: (p.neighborhood || '').trim() }); }
      }
      setAllNeighborhoods(out);
    }).catch(() => undefined);
  }, []);
  const cityOptions = Array.from(new Set(allNeighborhoods.map((x) => x.city).filter(Boolean))).sort();
  const neighborhoodOptions = Array.from(new Set(allNeighborhoods.filter((x) => x.neighborhood && (!city || x.city === city)).map((x) => x.neighborhood))).sort();

  const fetchProperties = async () => {
    setLoading(true);
    setCurrentPage(1);
    try {
      const list = await propertyService.getPublishedProperties({
        search: search.trim() || undefined,
        city: city || undefined,
        neighborhood: neighborhood || undefined,
        condition: newBuildOnly ? 'new_build' : undefined,
        type: type || undefined,
        minPrice: minPrice ? Number(minPrice) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        verifiedOnly: verifiedOnly || undefined,
        usage: usage || undefined,
        rooms: rooms ? Number(rooms) : undefined,
        amenities: amenities.length ? amenities : undefined,
      });

      let filtered = list;
      if (favoritesOnly) {
        const ids = favoriteService.getIds();
        filtered = filtered.filter(p => ids.includes(p.id));
      }
      if (chargesIncluded) {
        filtered = filtered.filter(p => p.charges_included);
      }
      setProperties(filtered);
    } catch (err) {
      console.error('Error fetching published properties:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProperties();
  }, [city, neighborhood, newBuildOnly, type, minPrice, maxPrice, verifiedOnly, chargesIncluded, usage, rooms, amenities, favoritesOnly]);

  const totalPages = Math.ceil(properties.length / PAGE_SIZE);
  const firstVisibleIndex = (currentPage - 1) * PAGE_SIZE;
  const visibleProperties = properties.slice(firstVisibleIndex, firstVisibleIndex + PAGE_SIZE);
  const pageItems: Array<number | 'start-ellipsis' | 'end-ellipsis'> = [];

  if (totalPages <= 7) {
    for (let page = 1; page <= totalPages; page += 1) pageItems.push(page);
  } else if (currentPage <= 4) {
    pageItems.push(1, 2, 3, 4, 5, 'end-ellipsis', totalPages);
  } else if (currentPage >= totalPages - 3) {
    pageItems.push(1, 'start-ellipsis', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
  } else {
    pageItems.push(1, 'start-ellipsis', currentPage - 1, currentPage, currentPage + 1, 'end-ellipsis', totalPages);
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchProperties();
  };

  const handleResetFilters = () => {
    setSearch('');
    setCity('');
    setNeighborhood('');
    setNewBuildOnly(false);
    setType('');
    
    setMinPrice('');
    setMaxPrice('');
    setVerifiedOnly(false);
    setChargesIncluded(false);
    setUsage('');
    setRooms('');
    setAmenities([]);
    setFavoritesOnly(false);
    setSearchParams({});
  };

  return (
    <>
      <Seo title="Logements à louer" description="Entrées coucher, studios, appartements, bureaux et commerces proposés par des bailleurs vérifiés. Filtrez par ville, budget et type de logement." path="/properties" />
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
      {/* En-tête */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
          Trouvez et louez votre logement en toute sérénité
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Des annonces vérifiées avec conditions d'entrée claires, charges et photos réelles.
        </p>
      </div>

      {/* Types de bien : défilement horizontal */}
      <div className="-mx-4 sm:mx-0">
        <div role="group" aria-label="Type de bien" className="flex gap-2 overflow-x-auto px-4 pb-1 sm:px-0 [scrollbar-width:thin]">
          <button
            type="button"
            aria-pressed={type === ''}
            onClick={() => setType('')}
            className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${type === '' ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400'}`}
          >
            Tous
          </button>
          {PROPERTY_TYPES.map((t) => (
            <button
              key={t.type}
              type="button"
              aria-pressed={type === t.type}
              onClick={() => setType(type === t.type ? '' : t.type)}
              className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${type === t.type ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400'}`}
            >
              {t.type}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-4">
        <form onSubmit={handleSearchSubmit} className="flex gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Rechercher par quartier, standing, mot-clé (ex: Cocody, Almadies, Bastos, climatisé)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-10 pr-3 rounded-md border border-slate-300 text-xs sm:text-sm placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
            />
          </div>
          <Button type="submit" variant="primary" size="md">
            Rechercher
          </Button>
          {(search || city || neighborhood || newBuildOnly || type || minPrice || maxPrice || verifiedOnly || chargesIncluded || usage || rooms || amenities.length > 0 || favoritesOnly) && (
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleResetFilters}
              title="Réinitialiser"
            >
              <RotateCcw className="h-4 w-4" />
            </Button>
          )}
        </form>

        {/* Detailed filters */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 border-t border-slate-100 text-xs">
          {/* Ville */}
          <div>
            <label htmlFor="f-city" className="block font-bold text-slate-700 mb-1">Ville</label>
            <select
              id="f-city"
              value={city}
              onChange={(e) => { setCity(e.target.value); setNeighborhood(''); }}
              className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:outline-none focus:border-slate-900 font-medium"
            >
              <option value="">Toutes les villes</option>
              {cityOptions.map((cty) => <option key={cty} value={cty}>{cty}</option>)}
            </select>
          </div>

          {/* Quartier / Zone */}
          <div>
            <label htmlFor="f-quartier" className="block font-bold text-slate-700 mb-1">Quartier / Zone</label>
            <select
              id="f-quartier"
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:outline-none focus:border-slate-900 font-medium"
            >
              <option value="">Tous les quartiers</option>
              {neighborhoodOptions.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>

          {/* Min Price */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Loyer min ({currentCurrency})</label>
            <input
              type="number"
              placeholder="Ex: 50"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs focus:outline-none focus:border-slate-900"
            />
          </div>

          {/* Max Price */}
          <div>
            <label className="block font-bold text-slate-700 mb-1">Loyer max ({currentCurrency})</label>
            <input
              type="number"
              placeholder="Ex: 500"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs focus:outline-none focus:border-slate-900"
            />
          </div>

          {/* Toggle Switches */}
          <div className="flex flex-col justify-end space-y-1.5 pt-1">
            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="rounded text-brand-600 focus:ring-brand-500"
              />
              <span className="flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-brand-600" />
                Bailleur vérifié CNI
              </span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={chargesIncluded}
                onChange={(e) => setChargesIncluded(e.target.checked)}
                className="rounded text-brand-600 focus:ring-brand-500"
              />
              <span className="flex items-center gap-1">
                Charges comprises
              </span>
            </label>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-xs space-y-3 -mt-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
          <div>
            <label htmlFor="f-usage" className="block font-bold text-slate-700 mb-1">Usage</label>
            <select id="f-usage" value={usage} onChange={(e) => setUsage(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 font-medium">
              <option value="">Tous les usages</option>
              {USAGE_CATEGORIES.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="f-rooms" className="block font-bold text-slate-700 mb-1">Pièces (minimum)</label>
            <select id="f-rooms" value={rooms} onChange={(e) => setRooms(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-800 font-medium">
              <option value="">Indifférent</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}+</option>)}
            </select>
          </div>
          <label className="inline-flex items-end gap-1.5 cursor-pointer pb-2 text-[11px] font-semibold text-slate-800">
            <input type="checkbox" checked={newBuildOnly} onChange={(e) => setNewBuildOnly(e.target.checked)} className="rounded text-brand-600" />
            Nouvelle construction uniquement
          </label>
          <label className="inline-flex items-end gap-1.5 cursor-pointer pb-2 text-[11px] font-semibold text-slate-800">
            <input type="checkbox" checked={favoritesOnly} onChange={(e) => setFavoritesOnly(e.target.checked)} className="rounded text-brand-600" />
            Mes favoris seulement
          </label>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-xs font-bold text-slate-700">Confort</legend>
          <div className="flex flex-wrap gap-2">
            {AMENITIES.map((a) => {
              const on = amenities.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setAmenities(on ? amenities.filter((x) => x !== a) : [...amenities, a])}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400'}`}
                >
                  {a}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          {properties.length} logement{properties.length > 1 ? 's' : ''} disponible{properties.length > 1 ? 's' : ''}
          {city ? ` à ${city}` : ''}{neighborhood ? `, ${neighborhood}` : ''}
        </span>
      </div>

      {/* Grid or Empty */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-72 rounded-lg bg-slate-100 animate-pulse border border-slate-200" />
          ))}
        </div>
      ) : properties.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {visibleProperties.map((property) => (
            <PropertyCard key={property.id} property={property} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Home}
          title="Aucun logement ne correspond à ces critères"
          description="Modifiez vos critères ou réinitialisez les filtres pour élargir votre recherche."
          actionLabel="Réinitialiser les filtres"
          onAction={handleResetFilters}
        />
      )}

      {!loading && properties.length > 0 && (
        <div className="flex flex-col gap-4 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-center text-sm text-slate-500 sm:text-left" aria-live="polite">
            Affichage de {firstVisibleIndex + 1} à {Math.min(firstVisibleIndex + PAGE_SIZE, properties.length)} sur {properties.length} logement{properties.length > 1 ? 's' : ''}
          </p>
          {totalPages > 1 && (
            <nav aria-label="Pagination des logements" className="flex items-center justify-center gap-1">
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                disabled={currentPage === 1}
                aria-label="Page précédente"
                className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Précédent</span>
              </button>
              {pageItems.map((item) => (
                typeof item === 'number' ? (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setCurrentPage(item)}
                    aria-label={`Page ${item}`}
                    aria-current={currentPage === item ? 'page' : undefined}
                    className={`h-9 min-w-9 rounded-md border px-2 text-sm font-semibold transition ${
                      currentPage === item
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item}
                  </button>
                ) : (
                  <span key={item} aria-hidden="true" className="px-1 text-slate-400">
                    ...
                  </span>
                )
              ))}
              <button
                type="button"
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                disabled={currentPage === totalPages}
                aria-label="Page suivante"
                className="inline-flex h-9 items-center gap-1 rounded-md border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="hidden sm:inline">Suivant</span>
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </nav>
          )}
        </div>
      )}

    </div>
    </>
  );
}
