import React, { useEffect, useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import { dossierService } from '../../services/dossier/dossierService';
import { compressImage } from '../../lib/imageCompress';
import { dialog } from '../../lib/dialog';

export const PHOTO_KINDS: Record<string, string> = { photo: 'Photo du bien', photo_avant: 'Avant intervention', photo_apres: 'Après intervention' };
const stamp = (iso: string) => { const d = new Date(iso); return `${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`; };

/** Photos horodatées (heure du serveur) d'un bien ou d'une intervention (avant / après). Rien ne se supprime. */
export function PhotosPanel({ propertyId, interventionId, kinds, onChange, readOnly }: { propertyId: string; interventionId?: string; kinds: string[]; onChange?: () => void; readOnly?: boolean }) {
  const [photos, setPhotos] = useState<(any & { url?: string })[]>([]);
  const [kind, setKind] = useState(kinds[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ref = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      const rows = await dossierService.photos(interventionId ? { intervention_id: interventionId } : { property_id: propertyId });
      const list = interventionId ? rows : rows.filter((r) => !r.intervention_id);
      const withUrl = await Promise.all(list.map(async (r) => ({ ...r, url: await dossierService.signedUrl(r.file_path).catch(() => undefined) })));
      setPhotos(withUrl); setError('');
    } catch (e: any) { setError(`${e.message} (la migration 0026 est-elle appliquée ?)`); }
  };
  useEffect(() => { load(); }, [propertyId, interventionId]);

  const upload = async (files?: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      for (const f of Array.from(files)) {
        const small = await compressImage(f, { maxSize: 1600, quality: 0.8, format: 'jpeg' }).catch(() => f);
        await dossierService.uploadDocument(small as File, { property_id: propertyId, intervention_id: interventionId || null, category: kind });
      }
      await load(); onChange?.();
    } catch (e: any) { await dialog.alert(e.message); }
    finally { setBusy(false); if (ref.current) ref.current.value = ''; }
  };

  return (
    <div className="space-y-3">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {!readOnly && <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {kinds.length > 1 && (
          <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm">
            {kinds.map((k) => <option key={k} value={k}>{PHOTO_KINDS[k]}</option>)}
          </select>
        )}
        <input ref={ref} type="file" accept="image/*" multiple capture="environment" onChange={(e) => upload(e.target.files)} className="hidden" />
        <button type="button" disabled={busy} onClick={() => ref.current?.click()} className="inline-flex items-center justify-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
          <Camera className="h-4 w-4" /> {busy ? 'Envoi…' : 'Ajouter des photos'}
        </button>
        <span className="text-[11px] text-slate-400">La date et l'heure sont enregistrées par le serveur · une photo ajoutée ne peut pas être supprimée.</span>
      </div>}
      {photos.length === 0 ? <p className="text-sm text-slate-500">Aucune photo pour le moment.</p> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map((ph) => (
            <figure key={ph.id} className="overflow-hidden rounded-lg border border-slate-200">
              {ph.url ? <a href={ph.url} target="_blank" rel="noreferrer"><img src={ph.url} alt={ph.name} loading="lazy" className="aspect-[4/3] w-full object-cover" /></a> : <div className="aspect-[4/3] bg-slate-100" />}
              <figcaption className="p-2 text-[11px] text-slate-500"><span className="font-semibold text-slate-700">{PHOTO_KINDS[ph.category] || 'Photo'}</span><br />{stamp(ph.created_at)}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}
