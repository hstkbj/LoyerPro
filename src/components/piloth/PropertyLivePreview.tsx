import React from 'react';
import { MapPin } from 'lucide-react';
import { draftCategories, draftTitle, kindOf, totalMonthly, totalUnits, unitPrice, type PropertyDraft } from '../../lib/pilothCatalog';
import { fcfa } from '../../lib/rentMonths';

/** Aperçu en direct de ce que le propriétaire est en train d'enregistrer. */
export function PropertyLivePreview({ draft, owner }: { draft: PropertyDraft; owner?: string }) {
  const kind = kindOf(draft.kind);
  const cats = draftCategories(draft);
  const units = totalUnits(cats) || (kind?.group === 'apartment' ? Number(draft.apartmentCount) || 0 : kind ? 1 : 0);
  const where = [draft.neighborhood, draft.city].filter((s) => s.trim()).join(', ');
  return (
    <div className="rounded-2xl border border-brand-200 bg-white p-4 shadow-xs">
      <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-brand-600">Aperçu en direct</div>
      {owner !== undefined && <div className="mb-2 text-xs text-slate-500">Propriétaire : <b className="text-slate-800">{owner || '—'}</b></div>}
      <div className="text-sm font-bold text-slate-900">{kind ? draftTitle(draft) : 'Votre bien'}</div>
      {where && <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3 w-3" />{where}</div>}
      {kind && <div className="mt-2 text-xs text-slate-500">{kind.label}{units ? ` · ${units} logement${units > 1 ? 's' : ''}` : ''}</div>}
      {cats.length > 0 && (
        <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
          {cats.map((c) => (
            <div key={c.id} className="flex items-start justify-between gap-2 text-xs">
              <span className="text-slate-700">{c.label}{c.count > 1 ? ` ×${c.count}` : ''}</span>
              <span className="whitespace-nowrap font-semibold text-slate-900">{fcfa(unitPrice(c))}</span>
            </div>
          ))}
          <div className="flex justify-between border-t border-slate-100 pt-2 text-xs"><span className="text-slate-500">Loyers par mois</span><b className="text-brand-700">{fcfa(totalMonthly(cats))}</b></div>
        </div>
      )}
      {draft.occupied !== null && units > 0 && (
        <div className="mt-2 text-[11px] text-slate-500">{draft.occupied ? `${draft.occupiedUnits !== '' ? draft.occupiedUnits : units} sur ${units} occupé${units > 1 ? 's' : ''}` : 'Actuellement libre'}</div>
      )}
    </div>
  );
}
