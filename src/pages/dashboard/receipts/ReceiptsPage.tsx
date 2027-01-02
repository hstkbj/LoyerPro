import React, { useEffect, useMemo, useState } from 'react';
import { Download, MessageCircle, Printer, Receipt, Search } from 'lucide-react';
import { PageHeader } from '../operations/shared';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { pilothService, type ReceiptRow } from '../../../services/piloth/pilothService';
import { fcfa, kindLabel, methodLabel, monthLabel, PAYMENT_KINDS } from '../../../lib/rentMonths';
import { printReceipts, downloadReceiptsPdf, whatsappReceipt, type ReceiptData } from '../../../lib/receiptPrint';

export const toReceiptData = (r: ReceiptRow): ReceiptData => ({
  number: r.number, kind: r.kind, label: r.label, period_month: r.period_month, amount: Number(r.amount), paid_at: r.paid_at, method: r.method,
  owner_name: r.owner_name, tenant_name: r.tenant?.full_name,
  property_title: r.unit_label || r.property?.title,
  property_address: [r.property?.address, r.property?.neighborhood, r.property?.city].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', '),
});

export function ReceiptsPage() {
  const [rows, setRows] = useState<ReceiptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [month, setMonth] = useState('');

  useEffect(() => {
    pilothService.listReceipts().then(setRows).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const months = useMemo(() => [...new Set(rows.map((r) => r.period_month))].sort().reverse(), [rows]);
  const filtered = rows.filter((r) =>
    (!kind || r.kind === kind) && (!month || r.period_month === month) &&
    (!q || `${r.number} ${r.tenant?.full_name || ''} ${r.property?.title || ''}`.toLowerCase().includes(q.toLowerCase())));

  return (
    <div className="space-y-6">
      <PageHeader title="Quittances" description="Générées automatiquement à chaque paiement enregistré ou payé en ligne. Archivées et consultables à tout moment." />
      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {loading ? (
        <div className="h-24 animate-pulse rounded-md bg-slate-200" />
      ) : rows.length === 0 ? (
        <EmptyState icon={Receipt} title="Aucune quittance pour le moment" description="Enregistrez un paiement depuis la liste des locataires : la quittance est créée automatiquement." />
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="N°, locataire, bien…" className="h-10 w-full rounded-lg border border-slate-300 pl-9 pr-3 text-sm focus:border-brand-600 focus:outline-none" />
            </div>
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
              <option value="">Tous les types</option>
              {PAYMENT_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
            </select>
            <select value={month} onChange={(e) => setMonth(e.target.value)} className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
              <option value="">Tous les mois</option>
              {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
            {filtered.length > 0 && <Button variant="outline" onClick={() => printReceipts(filtered.slice(0, 60).map(toReceiptData))}><Printer className="mr-1.5 h-4 w-4" />Imprimer la sélection</Button>}
            {filtered.length > 0 && <Button variant="outline" onClick={() => downloadReceiptsPdf(filtered.slice(0, 60).map(toReceiptData))}><Download className="mr-1.5 h-4 w-4" />Télécharger la sélection (PDF)</Button>}
          </div>
          <div className="overflow-x-auto rounded-md border border-slate-200 bg-white shadow-xs">
            <table className="min-w-[680px] w-full divide-y divide-slate-200 text-left text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-600">
                <tr><th className="px-4 py-3">N°</th><th className="px-4 py-3">Locataire</th><th className="px-4 py-3">Objet</th><th className="px-4 py-3">Mois</th><th className="px-4 py-3">Montant</th><th className="px-4 py-3">Payé le</th><th className="px-4 py-3">Mode</th><th className="px-4 py-3 text-right">Quittance</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3 font-mono text-[11px]">{r.number}</td>
                    <td className="px-4 py-3"><div className="font-semibold text-slate-900">{r.tenant?.full_name || '—'}</div><div className="text-[10px] text-slate-400">{r.property?.title}</div></td>
                    <td className="px-4 py-3">{kindLabel(r.kind, r.label)}</td>
                    <td className="px-4 py-3 capitalize">{monthLabel(r.period_month)}</td>
                    <td className="px-4 py-3 font-semibold">{fcfa(Number(r.amount))}</td>
                    <td className="px-4 py-3">{new Date(r.paid_at).toLocaleDateString('fr-FR')}</td>
                    <td className="px-4 py-3">{methodLabel(r.method)}</td>
                    <td className="px-4 py-3 text-right"><div className="inline-flex gap-1.5"><button onClick={() => printReceipts([toReceiptData(r)])} className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 font-semibold text-slate-700 hover:border-brand-600 hover:text-brand-700"><Printer className="h-3.5 w-3.5" />Imprimer</button><button onClick={() => downloadReceiptsPdf([toReceiptData(r)])} className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 font-semibold text-slate-700 hover:border-brand-600 hover:text-brand-700"><Download className="h-3.5 w-3.5" />PDF</button><button onClick={() => whatsappReceipt(toReceiptData(r), r.tenant?.phone, r.tenant?.access_token ? `${window.location.origin}/mes-quittances/${r.tenant.access_token}` : undefined)} className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-1 font-semibold text-emerald-700 hover:bg-emerald-100"><MessageCircle className="h-3.5 w-3.5" />WhatsApp</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
