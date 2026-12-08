import React, { useEffect, useState, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { propertyService } from '../../../services/properties/propertyService';
import type { Property } from '../../../types';

export const fieldClass =
  'flex h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20';
export const labelClass = 'mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700';

export function useMyProperties() {
  const location = useLocation();
  const includeManaged = location.pathname.startsWith('/gestion/');
  const [properties, setProperties] = useState<Property[]>([]);
  useEffect(() => {
    propertyService.getMyProperties(undefined, includeManaged).then(setProperties).catch(() => setProperties([]));
  }, [includeManaged]);
  const nameOf = useCallback((id: string) => properties.find((p) => p.id === id)?.title ?? 'Bien supprimé', [properties]);
  return { properties, nameOf };
}

export function PageHeader({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">{title}</h1>
        <p className="mt-0.5 text-xs text-slate-500">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function Panel({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <div className="space-y-4 rounded-md border border-slate-200 bg-white p-5 shadow-xs">
      {title && <h2 className="border-b border-slate-100 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-900">{title}</h2>}
      {children}
    </div>
  );
}

export const dateFr = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '-');
