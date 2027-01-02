/**
 * Vrai téléchargement de PDF (fichier .pdf enregistré sur l'appareil), sans boîte d'impression.
 * Le contenu est rendu dans un cadre caché à largeur fixe (mise en page « bureau » même sur téléphone),
 * capturé bloc par bloc, puis assemblé en pages A4 : un bloc n'est coupé que s'il dépasse une page.
 */
export type PdfFooter = { text: string; qr?: string };

const A4_W = 210, A4_H = 297, MARGIN = 10, FOOT = 12;

function waitFor(doc: Document) {
  const sheets = Array.from(doc.querySelectorAll('link[rel="stylesheet"]')) as HTMLLinkElement[];
  const imgs = Array.from(doc.images);
  const pending = [
    ...sheets.map((l) => new Promise<void>((res) => { if ((l as any).sheet) res(); else { l.addEventListener('load', () => res()); l.addEventListener('error', () => res()); } })),
    ...imgs.map((i) => new Promise<void>((res) => { if (i.complete) res(); else { i.addEventListener('load', () => res()); i.addEventListener('error', () => res()); } })),
  ];
  return Promise.race([Promise.all(pending), new Promise((r) => setTimeout(r, 8000))]);
}

export async function htmlToPdf(html: string, filename: string, opts: { width?: number; footer?: PdfFooter } = {}) {
  const width = opts.width || 794;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:1200px;border:0;visibility:hidden`;
  document.body.appendChild(frame);
  try {
    await new Promise<void>((res) => { frame.onload = () => res(); frame.srcdoc = html; });
    const doc = frame.contentDocument!;
    await waitFor(doc);
    try { await (doc as any).fonts?.ready; } catch { /* ignore */ }
    await new Promise((r) => setTimeout(r, 250));

    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
    let parent: HTMLElement = doc.body;
    while (parent.children.length === 1 && parent.firstElementChild && parent.firstElementChild.children.length > 1) parent = parent.firstElementChild as HTMLElement;
    const blocks = (Array.from(parent.children) as HTMLElement[]).filter((el) => {
      if (['SCRIPT', 'STYLE'].includes(el.tagName)) return false;
      const r = el.getBoundingClientRect();
      return r.height > 2 && getComputedStyle(el).display !== 'none';
    });

    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const contentW = A4_W - 2 * MARGIN;
    const pageBottom = A4_H - MARGIN - FOOT;
    let y = MARGIN;
    const gap = 2.5;

    for (let i = 0; i < blocks.length; i++) {
      const el = blocks[i];
      const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: width });
      const hmm = (canvas.height * contentW) / canvas.width;
      const room = pageBottom - y;
      if (hmm <= pageBottom - MARGIN) {
        if (hmm > room && y > MARGIN) { pdf.addPage(); y = MARGIN; }
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN, y, contentW, hmm);
        y += hmm + gap;
      } else {
        // Bloc plus haut qu'une page : on le découpe en tranches
        const pxPerMm = canvas.width / contentW;
        let done = 0;
        while (done < canvas.height) {
          if (y > MARGIN + 0.1 && pageBottom - y < 30) { pdf.addPage(); y = MARGIN; }
          const sliceMm = Math.min((pageBottom - y), (canvas.height - done) / pxPerMm);
          const slicePx = Math.floor(sliceMm * pxPerMm);
          if (slicePx < 5) { pdf.addPage(); y = MARGIN; continue; }
          const part = document.createElement('canvas');
          part.width = canvas.width; part.height = slicePx;
          part.getContext('2d')!.drawImage(canvas, 0, done, canvas.width, slicePx, 0, 0, canvas.width, slicePx);
          pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN, y, contentW, slicePx / pxPerMm);
          done += slicePx; y += slicePx / pxPerMm + gap;
          if (done < canvas.height) { pdf.addPage(); y = MARGIN; }
        }
      }
      const forceBreak = el.classList.contains('break-after-page') || /page-break-after\s*:\s*always/i.test(el.getAttribute('style') || '') || /page-break-after\s*:\s*always/i.test(blocks[i + 1]?.getAttribute('style') || '') && (blocks[i + 1]?.offsetHeight || 0) < 5;
      if (forceBreak && i < blocks.length - 1) { pdf.addPage(); y = MARGIN; }
    }

    // Pied de page sur chaque page
    const total = pdf.getNumberOfPages();
    for (let p = 1; p <= total; p++) {
      pdf.setPage(p);
      pdf.setDrawColor(226, 232, 240); pdf.line(MARGIN, A4_H - MARGIN - FOOT + 2, A4_W - MARGIN, A4_H - MARGIN - FOOT + 2);
      pdf.setFontSize(7); pdf.setTextColor(100, 116, 139);
      if (opts.footer?.text) pdf.text(opts.footer.text, MARGIN, A4_H - MARGIN - 3, { maxWidth: contentW - 30 });
      pdf.text(`Page ${p} / ${total}`, A4_W - MARGIN - 22, A4_H - MARGIN - 3);
      if (opts.footer?.qr) pdf.addImage(opts.footer.qr, 'PNG', A4_W - MARGIN - 10, A4_H - MARGIN - FOOT + 3, 10, 10);
    }
    pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
  } finally {
    frame.remove();
  }
}

/** Télécharge en PDF le contenu d'un élément de la page (styles de l'application repris). */
export async function elementToPdf(el: HTMLElement, filename: string, opts: { width?: number; footer?: PdfFooter } = {}) {
  const head = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map((n) => n.outerHTML).join('\n');
  const base = `<base href="${document.baseURI}">`;
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8">${base}${head}<style>body{margin:0;background:#fff}.no-print{display:none!important}</style></head><body>${el.outerHTML}</body></html>`;
  await htmlToPdf(html, filename, { width: opts.width || 900, footer: opts.footer });
}

/** Imprime uniquement cet élément (et non toute la page de l'application). */
export function printElement(el: HTMLElement, title = 'Document Daheemo') {
  const head = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map((n) => n.outerHTML).join('\n');
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><base href="${document.baseURI}"><title>${title}</title>${head}<style>body{margin:12mm;background:#fff}.no-print{display:none!important}</style></head><body>${el.outerHTML}<script>window.addEventListener("load",function(){setTimeout(function(){window.print()},500)})</script></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
  const w = window.open(url, '_blank');
  if (!w) { URL.revokeObjectURL(url); alert('Autorisez les fenêtres pop-up pour imprimer.'); return; }
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}
