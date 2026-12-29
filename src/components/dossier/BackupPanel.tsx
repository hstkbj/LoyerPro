import React, { useState } from 'react';
import { DatabaseBackup } from 'lucide-react';
import { dossierService } from '../../services/dossier/dossierService';
import { dialog } from '../../lib/dialog';

/** Sauvegarde : export complet des données du propriétaire en un fichier JSON à conserver. */
export function BackupPanel() {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const data = await dossierService.backup();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `daheemo-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e: any) { await dialog.alert(e.message || 'Sauvegarde impossible.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="max-w-3xl rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><DatabaseBackup className="h-4 w-4 text-brand-600" /> Sauvegarde de mes données</h2>
      <p className="mt-1 text-xs text-slate-500">Télécharge un fichier avec vos biens, locataires, contrats, paiements, quittances, dépenses, interventions, documents (références), relances, signatures et l'historique. Conservez-le en lieu sûr. Les fichiers (photos, PDF) restent stockés en ligne ; seule leur référence est incluse.</p>
      <button onClick={run} disabled={busy} className="mt-3 inline-flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{busy ? 'Préparation…' : 'Télécharger ma sauvegarde'}</button>
    </div>
  );
}
