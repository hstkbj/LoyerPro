const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export { esc };

export interface PrintSection { title: string; rows?: [string, string][]; table?: { head: string[]; body: string[][] }; images?: { src: string; caption: string }[] }

/** Ouvre le dossier dans une fenêtre d'impression (Enregistrer en PDF depuis la boîte d'impression). */
export type DossierOpts = { title: string; code: string; subtitle?: string; sections: PrintSection[]; ownerName?: string };

export function buildDossierHtml(opts: DossierOpts) {
  const now = new Date();
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(opts.title)} ${esc(opts.code)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #1f2937; font-size: 12px; }
  .head { display:flex; justify-content:space-between; border-bottom:2px solid #ea5d6e; padding-bottom:10px; margin-bottom:14px; }
  h1 { font-size: 20px; margin:0; color:#ea5d6e; } .code { font-size: 15px; font-weight: 700; }
  h2 { font-size: 13px; background:#fff5f6; padding:6px 8px; border-left:4px solid #ea5d6e; margin:16px 0 6px; }
  table { width:100%; border-collapse:collapse; } td, th { padding:5px 6px; border-bottom:1px solid #eef2f7; text-align:left; vertical-align:top; }
  td.k { width:34%; color:#6b7280; } th { background:#f8fafc; font-size:11px; }
  .imgs { display:flex; flex-wrap:wrap; gap:10px; margin-top:6px; } figure { margin:0; width:48%; } figure img { max-width:100%; max-height:150px; border:1px solid #e5e7eb; } figcaption { font-size:10px; color:#6b7280; }
  .foot { margin-top:22px; font-size:10px; color:#6b7280; border-top:1px solid #e5e7eb; padding-top:8px; }
</style></head><body>
  <div class="head"><div><h1>${esc(opts.title)}</h1><div style="color:#6b7280">${esc(opts.subtitle || '')}</div></div>
  <div style="text-align:right"><div class="code">#${esc(opts.code)}</div><div style="color:#6b7280">Édité le ${esc(now.toLocaleDateString('fr-FR'))} à ${esc(now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))}</div></div></div>
  ${opts.sections.map((s) => `<h2>${esc(s.title)}</h2>` +
    (s.rows ? `<table>${s.rows.map(([k, v]) => `<tr><td class="k">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : '') +
    (s.table ? `<table><tr>${s.table.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${s.table.body.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>` : '') +
    (s.images ? `<div class="imgs">${s.images.map((i) => `<figure><img src="${esc(i.src)}" alt=""><figcaption>${esc(i.caption)}</figcaption></figure>`).join('')}</div>` : '')).join('')}
  <div class="foot">Document généré par Daheemo Piloth${opts.ownerName ? ` pour ${esc(opts.ownerName)}` : ''}. Les dates et heures proviennent du serveur ; l'historique est conservé et non modifiable. Référence d'édition : ${esc(opts.code)}-${now.getTime().toString(36).toUpperCase()}.</div>
</body></html>`;
}

export function printDossier(opts: DossierOpts) {
  const html = buildDossierHtml(opts);
  const w = window.open('', '_blank');
  if (!w) { alert('Autorisez les fenêtres pop-up pour imprimer ou enregistrer en PDF.'); return; }
  w.document.open(); w.document.write(html); w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } catch { /* ignore */ } }, 400);
}

/** Télécharge le dossier comme vrai fichier PDF. */
export async function downloadDossierPdf(opts: DossierOpts) {
  const { htmlToPdf } = await import('./pdf');
  const safe = `${opts.title}-${opts.code}`.replace(/[^a-zA-Z0-9À-ÿ#_-]+/g, '-').replace(/-+/g, '-');
  await htmlToPdf(buildDossierHtml(opts), safe, { footer: { text: `Daheemo Piloth · ${opts.title} #${opts.code}` } });
}
