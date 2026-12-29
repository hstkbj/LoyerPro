import React, { useState } from 'react';
import { MapPin } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { dialog } from '../../lib/dialog';

const input = 'w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500';

/** Édition rapide du prix d'achat (rentabilité) et des coordonnées GPS d'un bien. */
export function PropertyValuePanel({ property, field, canEdit, onSaved }: { property: any; field: 'price' | 'gps'; canEdit: boolean; onSaved: () => void }) {
  const [price, setPrice] = useState(property.purchase_price ?? '');
  const [lat, setLat] = useState(property.latitude ?? '');
  const [lng, setLng] = useState(property.longitude ?? '');
  const [busy, setBusy] = useState(false);

  const save = async (patch: Record<string, unknown>) => {
    const sb = getSupabase(); if (!sb) return;
    setBusy(true);
    const { error } = await sb.from('properties').update(patch).eq('id', property.id);
    setBusy(false);
    if (error) { await dialog.alert(`${error.message} (la migration 0026 est-elle appliquée ?)`); return; }
    onSaved();
  };
  const locate = () => {
    if (!navigator.geolocation) { dialog.alert('Localisation indisponible sur cet appareil.'); return; }
    navigator.geolocation.getCurrentPosition((p) => { setLat(p.coords.latitude.toFixed(6)); setLng(p.coords.longitude.toFixed(6)); }, () => dialog.alert('Position refusée ou introuvable.'), { enableHighAccuracy: true, timeout: 10000 });
  };

  if (!canEdit) return null;
  if (field === 'price') return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <label className="flex-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Prix d'achat du bien (FCFA)
        <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className={`${input} mt-1 normal-case`} placeholder="ex. 25000000" /></label>
      <button disabled={busy} onClick={() => save({ purchase_price: price === '' ? null : Number(price) })} className="rounded-md bg-brand-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">{busy ? '…' : 'Enregistrer'}</button>
    </div>
  );
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Latitude<input value={lat} onChange={(e) => setLat(e.target.value)} className={`${input} mt-1`} placeholder="6.3703" inputMode="decimal" /></label>
        <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Longitude<input value={lng} onChange={(e) => setLng(e.target.value)} className={`${input} mt-1`} placeholder="2.3912" inputMode="decimal" /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={locate} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"><MapPin className="h-3.5 w-3.5" /> Utiliser ma position actuelle</button>
        <button disabled={busy} onClick={() => save({ latitude: lat === '' ? null : Number(lat), longitude: lng === '' ? null : Number(lng) })} className="rounded-md bg-brand-600 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60">{busy ? '…' : 'Enregistrer la position'}</button>
      </div>
    </div>
  );
}
