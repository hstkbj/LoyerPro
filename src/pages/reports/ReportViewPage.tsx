import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Printer } from 'lucide-react';
import { reportService } from '../../services/reports/reportService';
import { ReportView } from '../../components/reports/ReportView';

/** Affichage plein écran d'un rapport (propriétaire ou locataire) + téléchargement PDF / impression. */
export function ReportViewPage({ backTo }: { backTo: string }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [report, setReport] = useState<any>(null);
  const [error, setError] = useState('');
  useEffect(() => { reportService.get(String(id)).then((r) => (r ? setReport(r) : setError('Rapport introuvable.'))).catch((e) => setError(e.message)); }, [id]);

  const print = () => {
    const prev = document.title;
    document.title = report?.number || 'Rapport Daheemo'; // nom du fichier PDF proposé par le navigateur
    window.print();
    setTimeout(() => { document.title = prev; }, 1000);
  };

  return (
    <div id="report-root" className="fixed inset-0 z-[60] overflow-auto bg-rose-50/40">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2">
        <Link to={backTo} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700"><ArrowLeft className="h-4 w-4" /> Rapports</Link>
        {report && <div className="flex gap-2">
          <button onClick={print} className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-4 py-2 text-xs font-semibold text-white"><Download className="h-3.5 w-3.5" /> Télécharger mon rapport (PDF)</button>
          <button onClick={print} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"><Printer className="h-3.5 w-3.5" /> Imprimer</button>
        </div>}
      </div>
      {error && <div role="alert" className="m-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error} <button className="underline" onClick={() => navigate(backTo)}>Retour</button></div>}
      {!report && !error && <div className="m-4 h-64 animate-pulse rounded-2xl bg-slate-200" />}
      {report && <ReportView report={report} />}
      {report && <p className="no-print pb-6 text-center text-[11px] text-slate-500">Dans la fenêtre d'impression, choisissez « Enregistrer au format PDF » pour obtenir le fichier.</p>}
    </div>
  );
}
