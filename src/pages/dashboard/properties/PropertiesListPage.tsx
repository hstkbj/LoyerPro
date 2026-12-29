import React, { useState, useEffect } from 'react';
import { MANDAH_ENABLED } from '../../../lib/features';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { propertyService } from '../../../services/properties/propertyService';
import { typesOf } from '../../../lib/catalog';
import type { Property } from '../../../types';
import { formatFCFA } from '../../../lib/utils';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { EmptyState } from '../../../components/ui/EmptyState';
import {
  Home,
  Plus,
  Search,
  MapPin,
  ExternalLink,
  Edit2,
  Trash2,
  Globe,
  EyeOff,
  Building,
} from 'lucide-react';
import { dialog } from '../../../lib/dialog';
import { pilothOnboarding, type LotRow } from '../../../services/piloth/pilothService';
import { dossierService, type PortfolioData } from '../../../services/dossier/dossierService';
import { FolderOpen } from 'lucide-react';

export function PropertiesListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const includeManaged = location.pathname.startsWith('/gestion/');
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [lots, setLots] = useState<Record<string, LotRow[]>>({});
  const [portfolio, setPortfolio] = useState<PortfolioData | null>(null);

  const loadProperties = async () => {
    setLoading(true);
    try {
      const list = await propertyService.getMyProperties(undefined, includeManaged);
      setProperties(list);
      dossierService.loadPortfolio(includeManaged).then(setPortfolio).catch(() => setPortfolio(null));
      // Catégories de logements saisies à l'inscription Piloth (ou à l'ajout d'un bien).
      try {
        const all = await pilothOnboarding.listLots();
        const byProp: Record<string, LotRow[]> = {};
        for (const l of all) (byProp[l.property_id] ||= []).push(l);
        setLots(byProp);
      } catch { setLots({}); }
    } catch (err) {
      console.error('Error fetching user properties:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProperties();
  }, []);

  const handleTogglePublish = async (prop: Property) => {
    try {
      await propertyService.updateProperty(prop.id, {
        published: !prop.published,
      });
      await loadProperties();
    } catch (err) {
      console.error('Error toggling publication:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!(await dialog.confirm('Êtes-vous certain de vouloir supprimer ce bien ?', { danger: true }))) return;
    try {
      await propertyService.deleteProperty(id);
      await loadProperties();
    } catch (err) {
      console.error('Error deleting property:', err);
    }
  };

  const filteredProperties = properties.filter((p) => {
    const matchesSearch =
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      String((p as any).dh_code || '').toLowerCase().includes(search.toLowerCase().replace('#', '')) ||
      p.city.toLowerCase().includes(search.toLowerCase()) ||
      (p.neighborhood && p.neighborhood.toLowerCase().includes(search.toLowerCase()));
    const matchesStatus = !statusFilter || p.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Occupation par bien (contrats actifs / unités) et statut affiché
  const occupancyOf = (p: Property) => {
    const pLots = (portfolio?.lots || []).filter((l: any) => l.property_id === p.id);
    const units = pLots.reduce((n: number, l: any) => n + Number(l.unit_count || 1), 0) || 1;
    const active = (portfolio?.contracts || []).filter((c) => c.property_id === p.id);
    const hasWorks = (portfolio?.openInterventions?.[p.id] || 0) > 0;
    const occupied = Math.min(active.length, units);
    const label = hasWorks && !occupied ? 'En travaux' : occupied >= units ? 'Occupé' : occupied > 0 ? 'Partiellement occupé' : 'Libre';
    return { units, occupied, label, isBuilding: pLots.length > 0 };
  };
  const stats = (() => {
    const all = properties.map((p) => ({ p, o: occupancyOf(p) }));
    const buildings = all.filter((x) => x.o.isBuilding).length;
    const totalUnits = all.reduce((n, x) => n + x.o.units, 0);
    const occupiedUnits = all.reduce((n, x) => n + x.o.occupied, 0);
    const rents = all.reduce((n, x) => {
      const pl = (portfolio?.lots || []).filter((l: any) => l.property_id === x.p.id);
      return n + (pl.length ? pl.reduce((m: number, l: any) => m + l.unit_count * (Number(l.rent_amount) + Number(l.charges_amount || 0)), 0) : Number(x.p.price || 0));
    }, 0);
    const late = (portfolio?.contracts || []).filter((c) => (portfolio?.paid[c.id] || 0) < c.rent_amount && new Date().getDate() > (c.payment_day || 5)).length;
    return { total: properties.length, buildings, totalUnits, occupiedUnits, freeUnits: Math.max(0, totalUnits - occupiedUnits), rents, rate: totalUnits ? Math.round((occupiedUnits / totalUnits) * 100) : 0, late };
  })();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Mes biens</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Gérez vos appartements, villas, studios et locaux commerciaux.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!includeManaged && (
            <Button onClick={() => navigate('/dashboard/properties/new')} variant="primary" size="md">
              <Plus className="mr-1.5 h-4 w-4" />
              Ajouter un nouveau bien
            </Button>
          )}
          {includeManaged ? (
            <Button onClick={() => navigate('/gestion/properties/create')} variant="primary" size="md">
              <Globe className="mr-1.5 h-4 w-4" />
              Publier une annonce
            </Button>
          ) : MANDAH_ENABLED ? (
            <Button onClick={() => navigate('/dashboard/services')} variant="outline" size="md">
              <Globe className="mr-1.5 h-4 w-4" />
              Confier mon bien à Daheemo
            </Button>
          ) : null}
        </div>
      </div>

      {properties.length > 0 && portfolio && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Biens enregistrés', String(stats.total), `${stats.buildings} immeuble(s)`],
            ['Logements et locaux', String(stats.totalUnits), `${stats.occupiedUnits} occupé(s) · ${stats.freeUnits} disponible(s)`],
            ['Loyers mensuels', formatFCFA(stats.rents), `Taux d’occupation ${stats.rate} %`],
            ['Impayés ce mois', String(stats.late), stats.late ? 'loyer(s) en retard' : 'Tout est à jour'],
          ].map(([l, v, sub]) => (
            <div key={l} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{l}</p><p className="mt-1 text-lg font-extrabold text-ink">{v}</p><p className="text-[11px] text-slate-500">{sub}</p></div>
          ))}
        </div>
      )}

      {/* Filter Toolbar */}
      {properties.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Rechercher par nom, identifiant #DH, ville, quartier..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-slate-900"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-300 px-3 text-xs focus:outline-none focus:border-slate-900 bg-white"
          >
            <option value="">Tous les statuts</option>
            <option value="available">Disponible</option>
            <option value="rented">Loué</option>
            <option value="maintenance">En travaux</option>
          </select>
        </div>
      )}

      {/* Property List or Empty State */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-md bg-slate-200 animate-pulse" />
          ))}
        </div>
      ) : properties.length === 0 ? (
        <EmptyState
          icon={Home}
          title="Vous n'avez encore aucun bien"
          description="Commencez par ajouter votre premier bien pour le gérer, éditer des baux et le publier sur le site public."
          actionLabel="Ajouter un bien"
          onAction={() => navigate(includeManaged ? '/gestion/properties/create' : '/dashboard/properties/new')}
        />
      ) : filteredProperties.length === 0 ? (
        <div className="rounded-md border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Aucun bien ne correspond à votre recherche "{search}".
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredProperties.map((property) => {
            const hasPhoto = property.photos && property.photos.length > 0;
            const occ = occupancyOf(property);
            return (
              <div
                key={property.id}
                className="flex h-full flex-col rounded-md border border-slate-200 bg-white shadow-xs overflow-hidden"
              >
                {/* Image */}
                <div className="relative h-48 w-full shrink-0 cursor-pointer overflow-hidden bg-slate-100" onClick={() => !includeManaged && navigate(`/dashboard/properties/${property.id}`)}>
                  {hasPhoto ? (
                    <img
                      src={property.photos[0]}
                      alt={property.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center text-slate-400">
                      <Building className="h-8 w-8 mb-1 stroke-1" />
                      <span className="text-[10px]">Pas de photo</span>
                    </div>
                  )}

                  <div className="absolute top-2 left-2 flex gap-1">
                    <Badge variant="default" className="bg-white/90 text-slate-800 text-[10px]">
                      {typesOf(property).join(' · ')}
                    </Badge>
                  </div>

                  <div className="absolute top-2 right-2 flex gap-1">
                    <Badge
                      variant={portfolio ? (occ.label === 'Occupé' ? 'success' : occ.label === 'Libre' ? 'warning' : 'info') : property.status === 'available' ? 'success' : 'warning'}
                      className="text-[10px]"
                    >
                      {portfolio ? occ.label : property.status === 'available' ? 'Disponible' : property.status === 'rented' ? 'Loué' : 'En travaux'}
                    </Badge>
                  </div>
                </div>

                {/* Details */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    {(property as any).dh_code && <p className="mb-1 text-[11px] font-bold tracking-wide text-brand-700">#{(property as any).dh_code}{portfolio ? ` · ${occ.occupied}/${occ.units} ${occ.isBuilding ? 'unité(s) occupée(s)' : 'occupé'}` : ''}</p>}
                    <div className="flex items-center gap-1 text-[11px] text-slate-500 mb-1">
                      <MapPin className="h-3 w-3 text-slate-400" />
                      <span className="truncate">
                        {property.neighborhood ? `${property.neighborhood}, ` : ''}{property.city}
                      </span>
                    </div>
                    <h3 className="min-h-10 line-clamp-2 text-sm font-bold leading-5 text-slate-900">
                      {property.title}
                    </h3>
                    {(lots[property.id] || []).length > 0 ? (
                      <div className="mt-2 space-y-2">
                        <ul className="space-y-1">
                          {lots[property.id].map((l) => (
                            <li key={l.id} className="flex items-start justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-[11px]">
                              <span className="font-semibold text-slate-800">{l.label}{l.unit_count > 1 ? ` ×${l.unit_count}` : ''}</span>
                              <span className="shrink-0 text-slate-600">{formatFCFA(Number(l.rent_amount) + Number(l.charges_amount || 0))}{l.unit_count > 1 ? ' chacun' : ''}</span>
                            </li>
                          ))}
                        </ul>
                        <div className="flex items-baseline justify-between text-slate-900">
                          <span className="text-[11px] text-slate-500">
                            {lots[property.id].reduce((n, l) => n + l.unit_count, 0)} logement{lots[property.id].reduce((n, l) => n + l.unit_count, 0) > 1 ? 's' : ''} · loyers attendus
                          </span>
                          <span className="text-base font-extrabold">
                            {formatFCFA(lots[property.id].reduce((n, l) => n + l.unit_count * (Number(l.rent_amount) + Number(l.charges_amount || 0)), 0))}
                            <span className="text-xs font-normal text-slate-500"> / mois</span>
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-2 text-base font-extrabold text-slate-900">
                        {formatFCFA(property.price)} <span className="text-xs font-normal text-slate-500">/ mois</span>
                      </div>
                    )}
                  </div>

                  {/* Publication status & Action bar */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <button
                      onClick={() => includeManaged && handleTogglePublish(property)}
                      disabled={!includeManaged}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                        property.published
                          ? 'bg-brand-50 text-brand-700 hover:bg-brand-100'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                      title={!includeManaged ? (property.published ? 'En ligne sur le site' : 'Non publié : seul Daheemo publie les annonces') : property.published ? 'Cliquez pour dépublier' : 'Cliquez pour publier'}
                    >
                      {property.published ? (
                        <>
                          <Globe className="h-3 w-3" />
                          <span>Publié</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" />
                          <span>{includeManaged ? 'Brouillon' : 'Non publié'}</span>
                        </>
                      )}
                    </button>

                    <div className="flex items-center gap-1">
                      {!includeManaged && (
                        <Link to={`/dashboard/properties/${property.id}`} className="mr-1 inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-100" title="Ouvrir le dossier complet du bien">
                          <FolderOpen className="h-3.5 w-3.5" /> Dossier
                        </Link>
                      )}
                      {property.published && (
                        <Link
                          to={`/properties/${property.slug || property.id}`}
                          target="_blank"
                          className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
                          title="Aperçu public"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      )}
                      <button
                        onClick={() => navigate(`/dashboard/properties/${property.id}/edit`)}
                        className="p-1.5 text-slate-400 hover:text-slate-900 rounded"
                        title="Modifier"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(property.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                        title="Supprimer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
