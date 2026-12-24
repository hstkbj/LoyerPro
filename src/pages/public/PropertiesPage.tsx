import { Seo } from '../../components/seo/Seo';
import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { propertyService } from '../../services/properties/propertyService';
import type { Property } from '../../types';
import { PropertyCard } from '../../components/public/PropertyCard';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { USAGE_CATEGORIES, PROPERTY_TYPE_FILTERS, AMENITIES } from '../../lib/catalog';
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
  Plus,
} from 'lucide-react';

const PAGE_SIZE = 15;

export function PropertiesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentCurrency } = useGeo();
  const { user, isAgent } = useAuth();
  const publishTo = isAgent ? '/agent' : '/devenir-agent';

  const [properties, setProperties] = useState<Property[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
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
  const activeFiltersCount = [
    search.trim(),
    city,
    neighborhood,
    newBuildOnly,
    type,
    minPrice,
    maxPrice,
    verifiedOnly,
    chargesIncluded,
    usage,
    rooms,
    favoritesOnly,
  ].filter(Boolean).length + amenities.length;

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
    setMobileFiltersOpen(false);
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

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-8">
        <div className="min-w-0 lg:sticky lg:top-24">
          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            aria-controls="property-filters"
            onClick={() => setMobileFiltersOpen((open) => !open)}
            className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-brand-300 hover:text-brand-700 lg:hidden"
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Filtres
              {activeFiltersCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-xs text-white">
                  {activeFiltersCount}
                </span>
              )}
            </span>
            <span className="text-xs font-medium text-slate-500">{mobileFiltersOpen ? 'Masquer' : 'Afficher'}</span>
          </button>

          <aside
            id="property-filters"
            className={`${mobileFiltersOpen ? 'mt-3 block' : 'mt-3 hidden'} lg:mt-0 lg:block`}
          >
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-5 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Filtres</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Affinez votre recherche</p>
                </div>
                {activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Effacer
                  </button>
                )}
              </div>

              <form onSubmit={handleSearchSubmit} className="space-y-5">
                <div>
                  <label htmlFor="f-search" className="mb-1.5 block text-xs font-semibold text-slate-700">Recherche</label>
                  <div className="flex gap-2">
                    <div className="relative min-w-0 flex-1">
                      <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                      <input
                        id="f-search"
                        type="search"
                        placeholder="Ville, quartier, mot-clé..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="h-9 w-full rounded-md border border-slate-300 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                      />
                    </div>
                    <Button type="submit" variant="primary" size="sm" aria-label="Rechercher">
                      <Search className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <div>
                    <label htmlFor="f-city" className="mb-1.5 block text-xs font-semibold text-slate-700">Ville</label>
                    <select
                      id="f-city"
                      value={city}
                      onChange={(e) => { setCity(e.target.value); setNeighborhood(''); }}
                      className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    >
                      <option value="">Toutes les villes</option>
                      {cityOptions.map((cty) => <option key={cty} value={cty}>{cty}</option>)}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="f-quartier" className="mb-1.5 block text-xs font-semibold text-slate-700">Quartier / zone</label>
                    <select
                      id="f-quartier"
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    >
                      <option value="">Tous les quartiers</option>
                      {neighborhoodOptions.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </div>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-semibold text-slate-700">Budget mensuel ({currentCurrency})</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label htmlFor="f-min-price" className="mb-1 block text-[11px] text-slate-500">Minimum</label>
                      <input
                        id="f-min-price"
                        type="number"
                        min="0"
                        placeholder="Aucun"
                        value={minPrice}
                        onChange={(e) => setMinPrice(e.target.value)}
                        className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="f-max-price" className="mb-1 block text-[11px] text-slate-500">Maximum</label>
                      <input
                        id="f-max-price"
                        type="number"
                        min="0"
                        placeholder="Aucun"
                        value={maxPrice}
                        onChange={(e) => setMaxPrice(e.target.value)}
                        className="h-10 w-full rounded-md border border-slate-300 px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <div>
                    <label htmlFor="f-usage" className="mb-1.5 block text-xs font-semibold text-slate-700">Usage</label>
                    <select
                      id="f-usage"
                      value={usage}
                      onChange={(e) => setUsage(e.target.value)}
                      className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    >
                      <option value="">Tous les usages</option>
                      {USAGE_CATEGORIES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="f-rooms" className="mb-1.5 block text-xs font-semibold text-slate-700">Nombre minimum de pièces</label>
                    <select
                      id="f-rooms"
                      value={rooms}
                      onChange={(e) => setRooms(e.target.value)}
                      className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    >
                      <option value="">Indifférent</option>
                      {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} et plus</option>)}
                    </select>
                  </div>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <h3 className="text-xs font-semibold text-slate-700">Options</h3>
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={verifiedOnly}
                      onChange={(e) => setVerifiedOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    <ShieldCheck className="h-4 w-4 text-brand-600" aria-hidden="true" />
                    Bailleur vérifié CNI
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={chargesIncluded}
                      onChange={(e) => setChargesIncluded(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    Charges comprises
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={newBuildOnly}
                      onChange={(e) => setNewBuildOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    Nouvelle construction
                  </label>
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={favoritesOnly}
                      onChange={(e) => setFavoritesOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                    />
                    Mes favoris seulement
                  </label>
                </div>

                <fieldset className="border-t border-slate-100 pt-4">
                  <legend className="mb-2 text-xs font-semibold text-slate-700">Confort</legend>
                  <div className="flex flex-wrap gap-2">
                    {AMENITIES.map((amenity) => {
                      const selected = amenities.includes(amenity);
                      return (
                        <button
                          key={amenity}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setAmenities(selected ? amenities.filter((item) => item !== amenity) : [...amenities, amenity])}
                          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-brand-600 bg-brand-50 text-brand-700'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700'
                          }`}
                        >
                          {amenity}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                <Button type="submit" variant="primary" size="md" className="w-full lg:hidden">
                  Afficher {properties.length} logement{properties.length > 1 ? 's' : ''}
                </Button>
              </form>
            </div>
          </aside>
        </div>

        <section aria-label="Résultats des logements" className="min-w-0 space-y-6">
          <div className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-700">Type de logement</h2>
            <div
              role="group"
              aria-label="Type de logement"
              className="flex w-full min-w-0 flex-nowrap gap-2 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]"
            >
              <button
                type="button"
                aria-pressed={type === ''}
                onClick={() => setType('')}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  type === ''
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700'
                }`}
              >
                Tout
              </button>
              {PROPERTY_TYPE_FILTERS.map((propertyType) => (
                <button
                  key={propertyType.value}
                  type="button"
                  aria-pressed={type === propertyType.value}
                  onClick={() => setType(type === propertyType.value ? '' : propertyType.value)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    type === propertyType.value
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-700'
                  }`}
                >
                  {propertyType.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600" aria-live="polite">
              <span className="font-bold text-slate-900">{properties.length}</span> logement{properties.length > 1 ? 's' : ''} disponible{properties.length > 1 ? 's' : ''}
              {city ? ` à ${city}` : ''}{neighborhood ? `, ${neighborhood}` : ''}
            </p>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((index) => (
                <div key={index} className="h-72 animate-pulse rounded-lg border border-slate-200 bg-slate-100" />
              ))}
            </div>
          ) : properties.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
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
        </section>

        <section className="mt-10 rounded-2xl border border-brand-100 bg-brand-50 p-6 text-center">
          <h2 className="font-display text-lg font-bold text-ink">Agent immobilier ? Publiez vos annonces sur Daheemo</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">Créez votre compte agent, publiez vos biens et recevez les demandes de visite.</p>
          <div className="mt-4 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link to={publishTo} className="inline-flex h-11 items-center justify-center rounded-lg bg-brand-600 px-6 text-sm font-semibold text-white hover:bg-brand-700">Publier une annonce</Link>
          </div>
        </section>
      </div>

    </div>
    <Link
      to={publishTo}
      aria-label="Publier une annonce"
      className="fixed bottom-5 right-4 z-30 inline-flex h-14 w-14 items-center justify-center gap-2 rounded-full bg-brand-600 text-white shadow-lg shadow-brand-600/30 transition hover:bg-brand-700 sm:right-6 sm:h-12 sm:w-auto sm:px-5"
    >
      <Plus className="h-6 w-6 sm:h-5 sm:w-5" />
      <span className="hidden text-sm font-semibold sm:inline">Publier une annonce</span>
    </Link>
    </>
  );
}
