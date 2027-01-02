import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Archive, CalendarClock, ShieldCheck } from 'lucide-react';
import { Logo } from '../ui/Logo';

const f = (n: number) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR')} FCFA`;
const d = (iso: string) => { const [y, m, dd] = iso.slice(0, 10).split('-'); return `${dd}/${m}/${y}`; };
const longDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Porto-Novo' });
const stampOf = (iso: string) => `${longDate(iso)} à ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Porto-Novo' })}`;
const verifyUrl = (code: string) => `${window.location.origin}/verifier/${code}`;

const Sec = ({ n, title, right, children }: { n?: string; title: string; right?: string; children: React.ReactNode }) => (
  <section className="break-inside-avoid-page rounded-2xl border border-rose-100 bg-white p-5 shadow-sm print:shadow-none">
    <div className="mb-4 flex items-baseline justify-between gap-3"><h2 className="text-base font-bold text-slate-900">{n && <span className="mr-2 text-brand-600">{n}</span>}{title}</h2>{right && <span className="text-xs font-semibold text-brand-700">{right}</span>}</div>
    {children}
  </section>
);
const Kpi = ({ label, value, hint, tone = 'text-slate-900' }: { label: string; value: string; hint?: string; tone?: string }) => (
  <div className="rounded-xl bg-rose-50/60 p-3"><p className="text-[11px] font-medium text-slate-500">{label}</p><p className={`mt-1 text-base font-extrabold ${tone}`}>{value}</p>{hint && <p className="text-[10px] text-slate-500">{hint}</p>}</div>
);
const th = 'px-2 py-2 text-left text-[11px] font-semibold text-slate-600';

/** Page web d'un rapport figé : le contenu vient uniquement de l'instantané enregistré à la génération. */
export function ReportView({ report }: { report: any }) {
  const s = report.snapshot;
  const k = s.kpis, fin = s.finance, tenantSide = s.audience === 'tenant';
  const [qr, setQr] = useState('');
  useEffect(() => { QRCode.toDataURL(verifyUrl(s.meta.verify_code), { margin: 1, width: 220 }).then(setQr).catch(() => setQr('')); }, [s.meta.verify_code]);
  const maxBar = Math.max(1, ...fin.months.map((m: any) => Math.max(m.collected, m.expected)));
  const periodTxt = `du ${longDate(s.period.start)} au ${longDate(s.period.end)}`;
  const net = fin.net;

  return (
    <div id="report-content" className="mx-auto max-w-4xl space-y-5 bg-white p-4 sm:p-6 print:max-w-none print:space-y-3 print:p-0">
      {/* Pied de page répété sur chaque page imprimée */}
      <div className="print-footer hidden items-center justify-between gap-3 border-t border-slate-200 bg-white px-2 pt-1 text-[9px] text-slate-500 print:flex">
        <span>Daheemo · Rapport numérique sécurisé et horodaté · {s.meta.number}</span>
        <span className="flex items-center gap-2">Vérifier : {verifyUrl(s.meta.verify_code)}{qr && <img src={qr} alt="" className="h-9 w-9" />}</span>
      </div>

      {/* 1. Page de garde */}
      <section className="break-after-page overflow-hidden rounded-2xl border border-rose-100 bg-white shadow-sm print:shadow-none">
        <div className="bg-gradient-to-br from-brand-600 to-rose-400 p-6 text-white sm:p-8">
          <div className="flex items-start justify-between gap-3"><div className="rounded-lg bg-white/95 px-3 py-1.5"><Logo /></div>
            <div className="text-right text-xs"><p className="font-semibold">Document officiel</p><p className="opacity-90">Archivé à vie</p></div></div>
          <h1 className="mt-8 text-2xl font-extrabold leading-tight sm:text-3xl">{report.title}</h1>
          <p className="mt-2 max-w-xl text-sm opacity-95">Vue complète de {tenantSide ? 'votre logement et de vos paiements' : 'votre patrimoine, de vos revenus et de la gestion de vos biens'}, {periodTxt}{s.period.partial ? ' (période en cours, rapport partiel)' : ''}.</p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs"><span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1"><CalendarClock className="h-3.5 w-3.5" /> Horodaté le {stampOf(s.meta.generated_at)}</span><span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-1"><ShieldCheck className="h-3.5 w-3.5" /> Dossier numérique sécurisé</span></div>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-[1fr_auto] sm:p-6">
          <div className="space-y-3 text-sm">
            <div><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Numéro unique du rapport</p><p className="text-2xl font-extrabold text-brand-700">{s.meta.number}</p><p className="text-[11px] text-slate-500">Référence vérifiable · Piloth</p></div>
            <div><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Date et heure de génération</p><p className="font-semibold">{stampOf(s.meta.generated_at)}</p><p className="text-[11px] text-slate-500">Horodatage certifié Daheemo</p></div>
            <div><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tenantSide ? 'Locataire' : 'Propriétaire'}</p><p className="font-semibold">{tenantSide ? s.scope.tenant : s.owner.name}</p><p className="text-[11px] text-slate-500">Espace personnel Piloth{tenantSide ? ` · bailleur : ${s.owner.name}` : ''}</p></div>
          </div>
          <div className="flex flex-col items-center justify-center text-center">{qr && <img src={qr} alt="QR code de vérification" className="h-32 w-32" />}<p className="mt-1 max-w-[9rem] text-[10px] text-slate-500">Vérifiez l'authenticité de ce rapport, scannez pour vérifier</p></div>
        </div>
        <div className="px-5 pb-4 sm:px-6"><p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{tenantSide ? 'Logement concerné' : 'Patrimoine géré'}</p>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">{s.patrimony.map((p: any, i: number) => <li key={i}>• <b>{p.title}</b>{p.dh_code ? ` #${p.dh_code}` : ''}{p.lots ? ` (${p.lots} catégorie(s) de logements)` : ''}<span className="text-slate-500">{[p.type, p.location].filter(Boolean).length ? ` — ${[p.type, p.location].filter(Boolean).join(', ')}` : ''}</span></li>)}</ul></div>
        {!tenantSide && <div className="grid grid-cols-2 gap-2 px-5 pb-5 sm:grid-cols-5 sm:px-6">
          <Kpi label="Biens gérés" value={String(k.properties)} /><Kpi label="Taux d'occupation" value={`${k.occupancy} %`} /><Kpi label="Loyers encaissés" value={f(k.collected)} />
          <Kpi label="Recouvrement" value={`${k.recovery} %`} /><Kpi label="Revenu net" value={f(net)} tone="text-brand-700" /></div>}
        <p className="bg-rose-50 px-5 py-3 text-center text-xs font-semibold text-brand-700 sm:px-6">Preuve physique résumée de la gestion de {tenantSide ? 'votre logement' : 'votre patrimoine'}, archivée à vie dans votre espace Piloth.</p>
        <p className="px-5 py-3 text-center text-[10px] text-slate-500">Rapport vérifiable et non modifiable · Données extraites des dossiers numériques horodatés Piloth · Conservation sécurisée, accès 24/7</p>
      </section>

      {/* 2. Résumé */}
      <Sec n="2." title={tenantSide ? 'Résumé de mon logement' : 'Résumé général du patrimoine'} right={`${periodTxt.replace('du ', 'Du ').replace(' au ', ' au ')}`}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {!tenantSide && <Kpi label="Biens gérés" value={`${k.properties} bien(s)`} />}
          <Kpi label="Taux d'occupation" value={`${k.occupancy} %`} hint={`${k.months} mois pris en compte`} />
          <Kpi label={tenantSide ? 'Loyers dus' : 'Loyers attendus'} value={f(k.expected)} hint={`${k.months} mois`} />
          <Kpi label={tenantSide ? 'Loyers payés' : 'Loyers encaissés'} value={f(k.collected)} hint={`${k.recovery} % de recouvrement`} tone="text-emerald-700" />
          <Kpi label={tenantSide ? 'Solde dû' : 'Impayés'} value={f(k.unpaid)} hint={`${k.late_count} loyer(s) en retard`} tone={k.unpaid ? 'text-amber-700' : 'text-emerald-700'} />
          <Kpi label="Taux de recouvrement" value={`${k.recovery} %`} hint={k.recovery >= 95 ? 'Excellent' : k.recovery >= 80 ? 'Correct' : 'À améliorer'} />
        </div>
        {!tenantSide && s.properties.length > 0 && <div className="mt-4 rounded-xl bg-rose-50/60 p-3 text-sm"><p className="mb-1 font-semibold">Composition du patrimoine</p>
          <ul className="space-y-0.5 text-xs text-slate-700">{s.properties.map((p: any) => <li key={p.id}><b>{p.title}</b> {p.dh_code ? `#${p.dh_code}` : ''} : {f(p.rent)}/mois{p.lots.length > 0 && <span className="text-slate-500"> — {p.lots.map((l: any) => `${l.label}${l.dh_code ? ` #${l.dh_code}` : ''} ${f(l.rent)}${l.units > 1 ? ` × ${l.units}` : ''}`).join(' · ')}</span>}</li>)}</ul>
          <p className="mt-2 text-xs font-semibold">Loyers mensuels totaux : {f(s.monthly_rent)}</p></div>}
      </Sec>

      {/* 3. Finances */}
      <Sec n="3." title={tenantSide ? 'Mes loyers mois par mois' : 'Résumé financier et comptable'} right="Détail mensuel">
        <div className="mb-4 overflow-x-auto"><div className="flex h-40 min-w-[420px] items-end gap-1.5 border-b border-slate-200 px-1">
          {fin.months.map((m: any) => (
            <div key={m.key} className="flex h-full flex-1 flex-col items-center" title={`${m.label} : ${f(m.collected)} / ${f(m.expected)}`}>
              <div className="relative flex w-full flex-1 items-end justify-center">
                <div className="absolute w-full border-t-2 border-dashed border-slate-400" style={{ bottom: `${(m.expected / maxBar) * 100}%` }} />
                <div className="w-3/4 rounded-t bg-brand-500" style={{ height: `${Math.max(1, (m.collected / maxBar) * 100)}%` }} />
              </div>
              <span className="mt-1 text-[9px] text-slate-500">{m.label.slice(0, 3)}</span>
            </div>))}
        </div></div>
        <p className="-mt-2 mb-4 text-[10px] text-slate-500"><span className="mr-1 inline-block h-2 w-3 rounded-sm bg-brand-500" />{tenantSide ? 'Loyers payés' : 'Loyers encaissés'} · <span className="ml-1 inline-block w-4 border-t-2 border-dashed border-slate-400 align-middle" /> {tenantSide ? 'Loyer dû' : 'Loyers attendus'} · montants en FCFA</p>
        {!tenantSide && (
          <div className="mb-4 rounded-xl border border-slate-100 p-3 text-sm"><p className="mb-2 font-semibold">Compte de résultat</p>
            <dl className="space-y-1">
              <div className="flex justify-between"><dt>Loyers encaissés</dt><dd className="font-semibold text-emerald-700">+ {f(fin.collected)}</dd></div>
              <div className="flex justify-between"><dt>Charges (eau, électricité, syndic…)</dt><dd>− {f(fin.charges)}</dd></div>
              <div className="flex justify-between"><dt>Dépenses réparations et interventions</dt><dd>− {f(fin.repairs)}</dd></div>
              <div className="flex justify-between"><dt>Commissions Daheemo encaissées</dt><dd>− {f(fin.commissions)}</dd></div>
            </dl>
            <div className="mt-3 rounded-xl bg-brand-600 p-3 text-center text-white"><p className="text-[11px] opacity-90">Revenu net du propriétaire</p><p className="text-xl font-extrabold">{f(net)}</p><p className="text-[10px] opacity-90">Net = Encaissé − Charges − Réparations − Commissions</p></div>
          </div>)}
        <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-xs">
          <thead className="bg-rose-50"><tr><th className={th}>Mois</th><th className={th}>{tenantSide ? 'Loyer dû' : 'Loyers attendus'}</th><th className={th}>{tenantSide ? 'Payé' : 'Loyers encaissés'}</th>{!tenantSide && <><th className={th}>Charges</th><th className={th}>Réparations</th><th className={th}>Net</th></>}{tenantSide && <th className={th}>Reste</th>}</tr></thead>
          <tbody className="divide-y divide-slate-100">{fin.months.map((m: any) => <tr key={m.key}><td className="px-2 py-1.5 font-medium">{m.label}</td><td className="px-2 py-1.5">{f(m.expected)}</td><td className="px-2 py-1.5">{f(m.collected)}</td>{!tenantSide ? <><td className="px-2 py-1.5">{f(m.charges)}</td><td className="px-2 py-1.5">{f(m.repairs)}</td><td className="px-2 py-1.5 font-semibold">{f(m.net)}</td></> : <td className="px-2 py-1.5">{f(Math.max(0, m.expected - m.collected))}</td>}</tr>)}</tbody>
          <tfoot><tr className="bg-brand-600 font-bold text-white"><td className="px-2 py-2">Total</td><td className="px-2 py-2">{f(k.expected)}</td><td className="px-2 py-2">{f(fin.collected)}</td>{!tenantSide ? <><td className="px-2 py-2">{f(fin.charges)}</td><td className="px-2 py-2">{f(fin.repairs)}</td><td className="px-2 py-2">{f(net)}</td></> : <td className="px-2 py-2">{f(k.unpaid)}</td>}</tr></tfoot>
        </table></div>
        <p className="mt-2 text-[10px] text-slate-500">Montants en FCFA. {tenantSide ? 'Chaque paiement est justifié par une quittance horodatée.' : 'Charges et réparations justifiées par les pièces horodatées jointes en annexe.'}</p>
      </Sec>

      {/* Locataire : fin de bail / occupation */}
      {s.tenant && (
        <Sec n="" title={s.kind === 'lease_end' ? 'Bilan de l’occupation' : 'Mon dossier de location'}>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            <div className="flex justify-between"><dt className="text-slate-500">Locataire</dt><dd className="font-semibold">{s.tenant.name}{s.tenant.dh_code ? ` #${s.tenant.dh_code}` : ''}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Entrée</dt><dd>{d(s.tenant.move_in)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Total des loyers payés</dt><dd className="font-semibold">{f(s.tenant.total_paid)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Solde final</dt><dd className={s.tenant.balance ? 'font-semibold text-amber-700' : 'font-semibold text-emerald-700'}>{s.tenant.balance ? `${f(s.tenant.balance)} dû` : 'À jour'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Caution versée</dt><dd>{f(s.tenant.deposit)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">Caution restituée / retenue</dt><dd>{f(s.tenant.deposit_returned)} / {f(s.tenant.deposit_retained)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">État des lieux d'entrée</dt><dd>{s.tenant.entry_inspection ? d(String(s.tenant.entry_inspection)) : '—'}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-500">État des lieux de sortie</dt><dd>{s.tenant.exit_inspection ? d(String(s.tenant.exit_inspection)) : '—'}</dd></div>
            {s.tenant.exit_date && <div className="flex justify-between"><dt className="text-slate-500">Sortie</dt><dd>{d(String(s.tenant.exit_date))}{s.tenant.exit_reason ? ` · ${s.tenant.exit_reason}` : ''}</dd></div>}
          </dl>
          {s.tenant.deposit_note && <p className="mt-2 text-xs text-slate-600">Note sur la caution : {s.tenant.deposit_note}</p>}
          {s.tenant.other_payments.length > 0 && <div className="mt-3 text-xs"><p className="font-semibold">Charges payées (eau, électricité…)</p><ul>{s.tenant.other_payments.map((p: any, i: number) => <li key={i}>{p.label} {p.period ? `(${p.period})` : ''} : {f(p.amount)}</li>)}</ul></div>}
          {tenantSide && s.tenant.receipts.length > 0 && <div className="mt-3 text-xs"><p className="font-semibold">Quittances horodatées ({s.tenant.receipts.length})</p><p className="text-slate-600">{s.tenant.receipts.map((r: any) => `${r.number} (${r.period})`).join(' · ')}</p></div>}
        </Sec>
      )}

      {/* 4. Détail par bien */}
      <Sec n="4." title={tenantSide ? 'Mon logement' : 'Détail bien par bien'} right="Tout voir">
        <ul className="divide-y divide-slate-100">{s.properties.map((p: any) => (
          <li key={p.id} className="py-3 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-bold">{p.title} {p.dh_code && <span className="text-brand-700">#{p.dh_code}</span>}</p><p className="text-xs text-slate-500">{[p.description, p.location].filter(Boolean).join(' · ')}</p></div>
              <div className="text-right"><p className="font-bold">{f(p.rent)}/mois</p><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${p.status === 'En cours' ? 'bg-emerald-50 text-emerald-700' : p.status === 'Vacant' ? 'bg-slate-100 text-slate-600' : 'bg-amber-50 text-amber-700'}`}>{p.status}</span></div></div>
            {(p.tenant || p.lease) && <p className="mt-1 text-xs text-slate-600">{p.tenant}{p.lease ? ` · ${p.lease}` : ''}</p>}
            {p.movements.length > 0 ? <ul className="mt-1 list-inside list-disc text-xs text-slate-600">{p.movements.map((m: string, i: number) => <li key={i}>{m}</li>)}</ul> : <p className="mt-1 text-xs text-slate-500">Aucun mouvement sur la période.</p>}
            {p.inspection && <p className="mt-1 text-[11px] text-slate-500">{p.inspection}</p>}
          </li>))}</ul>
      </Sec>

      {/* 5. Chronologie */}
      <Sec n="5." title="Mouvements, contrats et interventions" right="Historique complet">
        {s.timeline.length === 0 ? <p className="text-sm text-slate-500">Aucun événement enregistré sur la période.</p> : (
          <ol className="space-y-1.5 border-l-2 border-brand-100 pl-4 text-sm">{s.timeline.map((e: any, i: number) => <li key={i}><span className="font-semibold text-brand-700">{d(e.at)}</span> — {e.text}</li>)}</ol>)}
        <p className="mt-2 text-[10px] text-slate-500">Liste générée automatiquement depuis les fiches Bien et Locataire. Aucune saisie manuelle dans le rapport.</p>
      </Sec>

      {/* 6. Annexes */}
      <Sec n="6." title="Annexes et preuves" right="Voir toutes les pièces">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[['Baux signés et horodatés', s.annexes.leases], ['États des lieux horodatés', s.annexes.inspections], ['Reçus de loyers', s.annexes.receipts], ['Factures interventions', s.annexes.invoices], ['Relevés de versements', s.annexes.statements], ['Dossier numérique complet', s.annexes.documents]].map(([l, n]) => (
            <div key={String(l)} className="rounded-xl bg-rose-50/60 p-3 text-center"><p className="text-xl font-extrabold text-brand-700">{String(n)}</p><p className="text-[11px] text-slate-600">{l}</p></div>))}
        </div>
        <p className="mt-2 text-[10px] text-slate-500">Données extraites des dossiers numériques horodatés Piloth. Chaque pièce est horodatée et archivée.</p>
      </Sec>

      {/* 7. Archivage */}
      <section className="rounded-2xl bg-gradient-to-r from-brand-600 to-rose-400 p-5 text-white">
        <div className="flex items-start gap-3"><Archive className="mt-0.5 h-6 w-6 shrink-0" /><div><p className="font-bold">Rapport archivé à vie dans Piloth, non modifiable</p><p className="text-xs opacity-95">Conservation sécurisée · Accès 24/7 · Horodatage certifié · Intégrité vérifiable par QR code</p><p className="mt-1 break-all text-[10px] opacity-90">Empreinte SHA-256 : {report.content_hash}</p></div></div>
      </section>
      <p className="pb-6 text-center text-[11px] text-slate-500">Rapport généré automatiquement à partir de votre espace Piloth. Document officiel Daheemo · {s.meta.number}</p>
    </div>
  );
}
