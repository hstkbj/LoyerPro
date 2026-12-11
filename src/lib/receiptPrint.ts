import { fcfa, kindLabel, methodLabel, monthLabel } from './rentMonths';

export interface ReceiptData {
  number: string;
  kind: string;
  label?: string | null;
  period_month: string;
  amount: number;
  paid_at: string;
  method?: string | null;
  owner_name?: string;
  tenant_name?: string;
  property_title?: string;
  property_address?: string;
}

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Document de quittance (HTML autonome) : numéro unique, parties, bien, objet, mois, montant, date, mode, mention légale. */
export function receiptHtml(r: ReceiptData): string {
  const objet = kindLabel(r.kind, r.label);
  const row = (k: string, v: string) => `<tr><td class="k">${esc(k)}</td><td class="v">${esc(v)}</td></tr>`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Quittance ${esc(r.number)}</title>
<style>
  @page { size: A4; margin: 18mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1f2937; margin: 0; }
  .wrap { max-width: 720px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; }
  h1 { font-size: 22px; margin: 0; color: #ea5d6e; letter-spacing: .5px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #ea5d6e; padding-bottom: 12px; margin-bottom: 18px; }
  .num { text-align: right; font-size: 12px; color: #6b7280; } .num b { display: block; font-size: 15px; color: #111827; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; } td { padding: 9px 4px; border-bottom: 1px solid #f1f5f9; vertical-align: top; }
  td.k { width: 38%; color: #6b7280; } td.v { font-weight: 600; }
  .amount { margin: 20px 0; padding: 14px; background: #fff5f6; border-radius: 10px; text-align: center; font-size: 24px; font-weight: 700; color: #ea5d6e; }
  .legal { font-size: 12px; color: #4b5563; line-height: 1.5; margin-top: 18px; }
  .foot { margin-top: 28px; display: flex; justify-content: space-between; font-size: 12px; color: #6b7280; }
</style></head><body><div class="wrap">
  <div class="head"><div><h1>QUITTANCE</h1><div style="font-size:12px;color:#6b7280;margin-top:4px">Daheemo — gestion locative</div></div>
  <div class="num">N° <b>${esc(r.number)}</b>Émise le ${esc(new Date(r.paid_at).toLocaleDateString('fr-FR'))}</div></div>
  <table>
    ${row('Bailleur', r.owner_name || 'Le bailleur')}
    ${row('Locataire', r.tenant_name || '—')}
    ${row('Bien loué', [r.property_title, r.property_address].filter(Boolean).join(' — ') || '—')}
    ${row('Objet du paiement', objet)}
    ${row('Période', monthLabel(r.period_month))}
    ${row('Date du paiement', new Date(r.paid_at).toLocaleDateString('fr-FR'))}
    ${row('Mode de paiement', methodLabel(r.method))}
  </table>
  <div class="amount">${esc(fcfa(r.amount))}</div>
  <p class="legal">Le bailleur reconnaît avoir reçu du locataire la somme indiquée ci-dessus au titre de « ${esc(objet)} » pour la période de ${esc(monthLabel(r.period_month))}, et lui en donne quittance, sous réserve de tous ses droits. Cette quittance est générée automatiquement par Daheemo et archivée dans l'espace du bailleur et du locataire ; son numéro est unique.</p>
  <div class="foot"><span>Signature du bailleur : ______________________</span><span>Document généré par Daheemo</span></div>
</div></body></html>`;
}

/** Ouvre la boîte d'impression (le navigateur permet aussi « Enregistrer en PDF »). */
export function printReceipts(list: ReceiptData[]) {
  if (!list.length) return;
  const body = list.map((r) => receiptHtml(r).replace(/^[\s\S]*?<body>/, '').replace(/<\/body>[\s\S]*$/, '')).join('<div style="page-break-after:always;height:1px"></div>');
  const head = receiptHtml(list[0]).match(/<head>[\s\S]*?<\/head>/)?.[0] || '';
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow!.document;
  doc.open();
  doc.write(`<!doctype html><html lang="fr">${head}<body>${body}</body></html>`);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow!.focus();
    iframe.contentWindow!.print();
    setTimeout(() => iframe.remove(), 2000);
  }, 250);
}
