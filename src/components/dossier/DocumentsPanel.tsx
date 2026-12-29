import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, Upload } from 'lucide-react';
import { dossierService } from '../../services/dossier/dossierService';
import { dialog } from '../../lib/dialog';

export const DOC_CATEGORIES: Record<string, string> = {
  bail: 'Contrat de bail', etat_lieux: 'État des lieux', titre_propriete: 'Titre de propriété', piece_identite: "Pièce d'identité",
  recu: 'Reçu', facture: 'Facture', devis: 'Devis', courrier: 'Courrier / préavis', autre: 'Document divers',
};

const stamp = (iso: string) => { const d = new Date(iso); return `${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`; };

/** Documents d'un bien ou d'un locataire : ajout, consultation, téléchargement. Rien ne se supprime. */
export function DocumentsPanel({ propertyId, tenantId, onChange, readOnly }: { propertyId?: string | null; tenantId?: string | null; onChange?: () => void; readOnly?: boolean }) {
  const [docs, setDocs] = useState<any[]>([]);
  const [category, setCategory] = useState('bail');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    try { setDocs((await dossierService.documents({ property_id: tenantId ? undefined : propertyId || undefined, tenant_id: tenantId || undefined })).filter((d) => !String(d.category).startsWith('photo'))); setError(''); }
    catch (e: any) { setError(`${e.message} (la migration 0025 est-elle appliquée ?)`); }
  };
  useEffect(() => { load(); }, [propertyId, tenantId]);

  const upload = async (file?: File | null) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) { await dialog.alert('Fichier trop lourd (10 Mo maximum).'); return; }
    setBusy(true);
    try { await dossierService.uploadDocument(file, { property_id: propertyId, tenant_id: tenantId, category }); await load(); onChange?.(); }
    catch (e: any) { await dialog.alert(e.message); }
    finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  const open = async (path: string) => {
    try { window.open(await dossierService.signedUrl(path), '_blank', 'noopener'); } catch (e: any) { await dialog.alert(e.message); }
  };

  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {!readOnly && <div className="flex flex-col gap-2 rounded-lg border border-dashed border-slate-300 p-3 sm:flex-row sm:items-center">
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm">
          {Object.entries(DOC_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input ref={fileRef} type="file" accept=".pdf,image/*,.doc,.docx" onChange={(e) => upload(e.target.files?.[0])} className="hidden" />
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="inline-flex items-center justify-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
          <Upload className="h-4 w-4" /> {busy ? 'Envoi…' : 'Ajouter un document'}
        </button>
        <span className="text-[11px] text-slate-400">PDF, image ou Word · 10 Mo max · conservé et horodaté, il ne peut pas être supprimé.</span>
      </div>}
      {docs.length === 0 ? <p className="text-sm text-slate-500">Aucun document pour le moment.</p> : (
        <ul className="divide-y divide-slate-100">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
              <div className="flex min-w-0 items-center gap-3">
                <FileText className="h-5 w-5 shrink-0 text-brand-600" />
                <div className="min-w-0"><p className="truncate text-sm font-semibold text-ink">{d.name}</p>
                  <p className="text-xs text-slate-500">{DOC_CATEGORIES[d.category] || d.category} · ajouté le {stamp(d.created_at)}</p></div>
              </div>
              <button onClick={() => open(d.file_path)} className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Download className="h-3.5 w-3.5" /> Ouvrir</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
