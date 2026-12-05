import React, { useEffect, useState } from 'react';
import { Database, Download, Loader2 } from 'lucide-react';
import { adminFetch, adminDownload } from '../../services/admin/adminApi';
import { PageHeader, Panel } from '../dashboard/operations/shared';

const LABELS: Record<string, string> = {
  profiles: 'Utilisateurs', properties: 'Biens', tenants: 'Locataires', contracts: 'Contrats', payments: 'Paiements de loyer',
  expenses: 'Dépenses', visits: 'Demandes de visite', inquiries: 'Renseignements', property_applications: 'Candidatures',
  management_requests: 'Demandes de gestion', property_management_requests: 'Passages en Gestion', referrals: 'Parrainages',
  payment_reminders: 'Rappels de loyer', transactions: 'Transactions FedaPay', subscriptions: 'Abonnements (historique)',
  email_logs: "Journal d'e-mails", message_logs: 'Journal SMS / WhatsApp / push', communication_campaigns: 'Campagnes',
};

export function SuperAdminDataPage() {
  const [rows, setRows] = useState<{ table: string; count: number | null; missing: boolean }[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    adminFetch<{ tables: { table: string; count: number | null; missing: boolean }[] }>('/api/admin/data/overview')
      .then((r) => setRows(r.tables)).catch((e) => setError(e.message));
  }, []);

  const download = async (table: string, format: 'csv' | 'json') => {
    setBusy(`${table}-${format}`); setError('');
    try { await adminDownload(`/api/admin/data/export?table=${table}&format=${format}`, `${table}.${format}`); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(''); }
  };

  const total = rows?.reduce((s, r) => s + (r.count || 0), 0) ?? 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Gestion des données" description="Volume de chaque table et export (CSV compatible Excel, ou JSON) pour sauvegarde, comptabilité ou audit." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      <Panel title="Tables">
        {!rows && !error && <p className="text-sm text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Chargement…</p>}
        {rows && (
          <>
            <p className="flex items-center gap-2 text-xs text-slate-500"><Database className="h-4 w-4 text-brand-600" /> {total.toLocaleString('fr-FR')} enregistrements au total. Les numéros de pièce d'identité des locataires ne sont jamais exportés.</p>
            <ul className="divide-y divide-slate-100">
              {rows.map((r) => (
                <li key={r.table} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{LABELS[r.table] || r.table}</p>
                    <p className="font-mono text-[11px] text-slate-400">{r.table}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.missing ? <span className="text-[11px] font-medium text-amber-700">Table absente (migration ?)</span> : (
                      <>
                        <span className="mr-2 text-sm font-semibold tabular-nums text-slate-900">{(r.count ?? 0).toLocaleString('fr-FR')}</span>
                        {(['csv', 'json'] as const).map((f) => (
                          <button key={f} disabled={!r.count || busy === `${r.table}-${f}`} onClick={() => download(r.table, f)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold uppercase text-slate-700 hover:bg-slate-50 disabled:opacity-40">
                            <Download className="h-3.5 w-3.5" /> {f}
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Panel>
    </div>
  );
}
