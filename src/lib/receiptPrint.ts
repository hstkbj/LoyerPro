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

function combined(list: ReceiptData[]): string {
  const body = list.map((r) => receiptHtml(r).replace(/^[\s\S]*?<body>/, '').replace(/<\/body>[\s\S]*$/, '')).join('<div style="page-break-after:always;height:1px"></div>');
  const head = receiptHtml(list[0]).match(/<head>[\s\S]*?<\/head>/)?.[0] || '';
  return `<!doctype html><html lang="fr">${head.replace('</head>', '<meta name="viewport" content="width=device-width,initial-scale=1"></head>')}<body>${body}</body></html>`;
}

/** Télécharge la quittance comme fichier HTML autonome (repli si le navigateur bloque la nouvelle fenêtre). */
export function downloadReceipts(list: ReceiptData[]) {
  if (!list.length) return;
  const blob = new Blob([combined(list)], { type: 'text/html;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `quittance-${list[0].number}.html`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/**
 * Ouvre la quittance seule dans sa propre fenêtre puis lance l'impression
 * (« Enregistrer en PDF » dans la boîte d'impression). Plus d'iframe : sur mobile
 * celle-ci imprimait la page de l'application au lieu de la quittance.
 */
export function printReceipts(list: ReceiptData[]) {
  if (!list.length) return;
  const html = combined(list).replace('</body>', '<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},400)})</script></body>');
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const w = window.open(url, '_blank');
  if (!w) { URL.revokeObjectURL(url); downloadReceipts(list); return; }
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}

/** Message WhatsApp : récapitulatif de la quittance (+ lien vers l'espace du locataire si connu). */
export function whatsappReceipt(r: ReceiptData, phone?: string | null, link?: string) {
  const lines = [
    `*Quittance ${r.number}*`,
    `${kindLabel(r.kind, r.label)} — ${monthLabel(r.period_month)}`,
    `Montant : ${fcfa(r.amount)}`,
    `Payé le ${new Date(r.paid_at).toLocaleDateString('fr-FR')} (${methodLabel(r.method)})`,
    r.tenant_name ? `Locataire : ${r.tenant_name}` : '',
    [r.property_title, r.property_address].filter(Boolean).length ? `Bien loué : ${[r.property_title, r.property_address].filter(Boolean).join(' — ')}` : '',
    r.owner_name ? `Bailleur : ${r.owner_name}` : '',
    link ? `\nVoir / télécharger la quittance : ${link}` : '',
    '\nDaheemo — gestion locative',
  ].filter(Boolean).join('\n');
  let digits = String(phone || '').replace(/[^0-9]/g, '').replace(/^00/, '');
  if (digits && digits.length <= 10) digits = '229' + digits.replace(/^01/, '').replace(/^0+/, '');
  window.open(`https://wa.me/${digits}?text=${encodeURIComponent(lines)}`, '_blank');
}

/** Télécharge la quittance (ou la sélection) comme vrai fichier PDF. */
export async function downloadReceiptsPdf(list: ReceiptData[]) {
  if (!list.length) return;
  const { htmlToPdf } = await import('./pdf');
  await htmlToPdf(combined(list), list.length === 1 ? `quittance-${list[0].number}` : `quittances-${list.length}`, { footer: { text: 'Daheemo · Quittance de loyer' } });
}
