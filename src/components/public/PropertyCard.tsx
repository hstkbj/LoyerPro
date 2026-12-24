import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { typesOf, roomsSummary, entryConditions } from '../../lib/catalog';
import type { Property } from '../../types';
import { useGeo } from '../../contexts/GeoContext';
import { MapPin, Bed, Bath, Maximize2, Building, ShieldCheck, Check } from 'lucide-react';
import { Heart } from 'lucide-react';
import { favoriteService } from '../../services/favorites/favoriteService';
import { Badge } from '../ui/Badge';
import { PhotoSlider } from './PhotoSlider';

interface PropertyCardProps {
  property: Property;
  key?: React.Key;
}

export function PropertyCard({ property }: PropertyCardProps) {
  const { formatPrice } = useGeo();
  const hasPhoto = property.photos && property.photos.length > 0;
  const photoUrl = hasPhoto ? property.photos[0] : null;

  const [fav, setFav] = useState(() => favoriteService.isFavorite(property.id));
  useEffect(() => {
    const sync = () => setFav(favoriteService.isFavorite(property.id));
    window.addEventListener(favoriteService.EVENT, sync);
    return () => window.removeEventListener(favoriteService.EVENT, sync);
  }, [property.id]);

  const isVerified = property.owner_verified || property.owner?.is_verified || property.owner?.verification_status === 'verified';

  return (
    <div className="group flex h-full flex-col rounded-lg border border-slate-200/90 bg-white overflow-hidden shadow-2xs hover:border-slate-300 hover:shadow-md transition-all">
      {/* Thumbnail */}
      <Link to={`/properties/${property.slug || property.id}`} className="relative block aspect-16/10 bg-slate-100 overflow-hidden">
        {photoUrl ? (
          <div className="absolute inset-0 group-hover:scale-105 transition-transform duration-300">
            <PhotoSlider photos={property.photos} alt={`${property.title}${property.city ? ` – ${property.city}` : ''}`} max={6} width={640} height={400} />
          </div>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center text-slate-400 p-4">
            <Building className="h-10 w-10 mb-1 stroke-1" />
            <span className="text-xs">Photos à venir</span>
          </div>
        )}

        <button
          type="button"
          aria-pressed={fav}
          aria-label={fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); favoriteService.toggle(property.id); }}
          className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 shadow-xs transition-transform hover:scale-105"
        >
          <Heart className={fav ? 'h-4.5 w-4.5 fill-brand-500 text-brand-500' : 'h-4.5 w-4.5 text-slate-600'} />
        </button>

        {/* Badges on image */}
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <Badge variant="default" className="bg-white/95 text-slate-900 font-bold text-[11px] shadow-2xs">
            {typesOf(property).join(' · ')}
          </Badge>
          {isVerified && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-brand-600 text-white shadow-xs">
              <ShieldCheck className="h-3 w-3" />
              <span>Vérifié</span>
            </span>
          )}
        </div>

        <div className="absolute bottom-2.5 right-3">
          <Badge
            variant={property.status === 'available' ? 'success' : 'warning'}
            className="shadow-xs font-semibold text-[10px]"
          >
            {property.status === 'available' ? 'Disponible' : property.status === 'rented' ? 'Loué' : 'En travaux'}
          </Badge>
        </div>

        {property.charges_included && (
          <div className="absolute bottom-2.5 left-3">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-900/80 text-white">
              Charges comprises
            </span>
          </div>
        )}
      </Link>

      {/* Content */}
      <div className="p-4 flex flex-col flex-1 justify-between space-y-3">
        <div>
          {/* Location */}
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <span className="truncate">
              {property.neighborhood ? `${property.neighborhood}, ` : ''}{property.city}
              {property.country ? ` · ${property.country}` : ''}
            </span>
          </div>

          {/* Title */}
          <Link
            to={`/properties/${property.slug || property.id}`}
            className="block min-h-10 overflow-hidden text-sm font-bold leading-5 text-slate-900 hover:text-brand-700 transition-colors"
            style={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2 }}
          >
            {property.title}
          </Link>

          {/* Room Specs & Details */}
          <div className="flex flex-wrap items-center gap-2 mt-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
            {roomsSummary(property).length > 0 && (
              <span className="flex items-center gap-1" title={roomsSummary(property).join(', ')}>
                <Bed className="h-3.5 w-3.5 text-slate-400" />
                <span>{roomsSummary(property).join(' · ')}</span>
              </span>
            )}
            {property.bathroom_type ? (
              <span className="flex items-center gap-1">
                <Bath className="h-3.5 w-3.5 text-slate-400" />
                <span>{property.bathroom_type === 'private' ? 'SDB privée' : 'SDB partagée'}</span>
              </span>
            ) : property.bathrooms > 0 ? (
              <span className="flex items-center gap-1">
                <Bath className="h-3.5 w-3.5 text-slate-400" />
                <span>{property.bathrooms} sdb.</span>
              </span>
            ) : null}
            {property.surface && property.surface > 0 ? (
              <span className="flex items-center gap-1">
                <Maximize2 className="h-3.5 w-3.5 text-slate-400" />
                <span>{property.surface} m²</span>
              </span>
            ) : null}
            {entryConditions(property).length > 0 && (
              <span className="basis-full text-[11px] text-slate-500">
                {entryConditions(property).filter((c) => c.label !== 'Caution eau & électricité').map((c) => `${c.label} ${c.value.replace(' mois', '')}`).join(' · ')}
                {entryConditions(property).some((c) => c.label === 'Caution eau & électricité') ? ' · + caution eau/élec.' : ''}
              </span>
            )}
          </div>
        </div>

        {/* Price & CTA */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold leading-none">
              Loyer mensuel
            </span>
            <span className="text-base font-extrabold text-slate-900">
              {formatPrice(property.price, property.currency)}
            </span>
          </div>

          <Link
            to={`/properties/${property.slug || property.id}`}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-lg bg-slate-100 hover:bg-slate-900 text-slate-800 hover:text-white transition-colors"
          >
            Consulter
          </Link>
        </div>
      </div>
    </div>
  );
}
