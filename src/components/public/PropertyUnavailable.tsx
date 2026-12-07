import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Home, SearchX } from 'lucide-react';
import { Seo } from '../seo/Seo';
import { Button } from '../ui/Button';
import { PropertyCard } from './PropertyCard';
import { propertyService } from '../../services/properties/propertyService';
import type { Property } from '../../types';

/** Affichée quand une annonce a été retirée, louée ou n'existe plus : propose d'autres biens. */
export function PropertyUnavailable({ city, excludeId }: { city?: string; excludeId?: string }) {
  const [similar, setSimilar] = useState<Property[]>([]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        let list = city ? await propertyService.getPublishedProperties({ city }) : [];
        list = list.filter((p) => p.id !== excludeId && p.status === 'available');
        if (list.length < 3) {
          const more = (await propertyService.getPublishedProperties({})).filter(
            (p) => p.id !== excludeId && p.status === 'available' && !list.some((x) => x.id === p.id)
          );
          list = [...list, ...more];
        }
        if (alive) setSimilar(list.slice(0, 6));
      } catch {
        /* pas de suggestions : le message et les boutons suffisent */
      }
    })();
    return () => { alive = false; };
  }, [city, excludeId]);

  return (
    <>
      <Seo title="Annonce indisponible" description="Cette annonce n'est plus disponible sur Daheemo." noindex />
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-lg space-y-4 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-50 text-brand-600">
            <SearchX className="h-7 w-7" />
          </span>
          <h1 className="font-display text-2xl font-bold text-ink">Ce bien n'est plus disponible</h1>
          <p className="text-sm text-slate-600">
            Cette annonce a été retirée, le bien est déjà loué, ou le lien n'est plus valable. D'autres logements peuvent vous convenir.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/properties"><Button variant="primary">Voir les logements disponibles</Button></Link>
            <Link to="/"><Button variant="outline"><Home className="mr-2 h-4 w-4" />Retour à l'accueil</Button></Link>
          </div>
        </div>

        {similar.length > 0 && (
          <section aria-labelledby="similar-title" className="mt-14">
            <h2 id="similar-title" className="mb-4 font-display text-lg font-semibold text-ink">
              {city ? `D'autres biens à ${city} et ailleurs` : 'D’autres biens pour vous'}
            </h2>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {similar.map((p) => <PropertyCard key={p.id} property={p} />)}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
