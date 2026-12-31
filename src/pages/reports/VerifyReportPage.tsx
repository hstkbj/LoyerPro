import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { BadgeCheck, ShieldX } from 'lucide-react';
import { reportService } from '../../services/reports/reportService';
import { Logo } from '../../components/ui/Logo';

/** Page publique ouverte par le QR code : authenticité seulement, jamais de montants ni de nom complet. */
export function VerifyReportPage() {
  const { code } = useParams();
  const [res, setRes] = useState<Awaited<ReturnType<typeof reportService.verify>> | undefined>(undefined);
  const [error, setError] = useState('');
  useEffect(() => { reportService.verify(String(code)).then(setRes).catch((e) => setError(e.message)); }, [code]);
  const fr = (iso: string) => iso.split('-').reverse().join('/');
  return (
    <div className="flex min-h-screen flex-col items-center bg-rose-50/40 p-4">
      <div className="my-6"><Logo /></div>
      <div className="w-full max-w-md rounded-2xl border border-rose-100 bg-white p-6 text-center shadow-sm">
        {res === undefined && !error && <div className="h-32 animate-pulse rounded-xl bg-slate-100" />}
        {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
        {res === null && (<><ShieldX className="mx-auto h-12 w-12 text-rose-500" /><h1 className="mt-3 text-lg font-bold">Rapport introuvable</h1><p className="mt-1 text-sm text-slate-600">Ce code ne correspond à aucun rapport Daheemo. Le document n'est pas authentique ou le code est incomplet.</p></>)}
        {res && (<>
          <BadgeCheck className="mx-auto h-12 w-12 text-emerald-600" />
          <h1 className="mt-3 text-lg font-bold text-emerald-700">Rapport authentique</h1>
          <p className="mt-1 text-xs text-slate-500">Ce rapport a bien été généré et archivé par Daheemo.</p>
          <dl className="mt-4 space-y-2 text-left text-sm">
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Numéro</dt><dd className="font-bold text-brand-700">{res.number}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Propriétaire</dt><dd>{res.owner_masked}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Généré le</dt><dd>{new Date(res.created_at).toLocaleString('fr-FR', { timeZone: 'Africa/Porto-Novo' })}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Période</dt><dd>{fr(res.period_start)} – {fr(res.period_end)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Empreinte</dt><dd className="font-mono text-xs">{res.content_hash}…</dd></div>
          </dl>
          <p className="mt-4 text-[11px] text-slate-500">Par sécurité, aucun montant ni nom complet n'est affiché ici. Comparez l'empreinte avec celle imprimée en bas du rapport.</p>
        </>)}
      </div>
    </div>
  );
}
