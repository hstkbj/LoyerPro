import React, { useEffect, useRef, useState } from 'react';
import { Download, PenLine, Printer } from 'lucide-react';
import { dossierService } from '../../services/dossier/dossierService';
import { printDossier, downloadDossierPdf, type DossierOpts } from '../../lib/dossierPrint';
import { formatFCFA } from '../../lib/utils';
import { dialog } from '../../lib/dialog';

const stamp = (iso: string) => { const d = new Date(iso); return `${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`; };

/** Texte canonique du bail : c'est lui qui est « scellé » par l'empreinte SHA-256 au moment de signer. */
export function leaseText(c: any, tenant: any, prop: any, ownerName: string) {
  return [
    'CONTRAT DE BAIL', `Bailleur : ${ownerName}`, `Locataire : ${tenant?.full_name} (${tenant?.dh_code || ''})`,
    `Bien : ${prop?.title} (${prop?.dh_code || ''}) — ${[prop?.address, prop?.neighborhood, prop?.city].filter(Boolean).join(', ')}`,
    `Début : ${c.start_date} · Fin : ${c.end_date || 'non précisée'}`, `Loyer mensuel : ${c.rent_amount} FCFA, payable le ${c.payment_day || 5} de chaque mois`,
    `Caution : ${c.deposit_amount || 0} FCFA`, `Référence contrat : ${c.id}`,
  ].join('\n');
}

async function sha256(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function Pad({ onSave, busy, label }: { onSave: (png: string) => void; busy: boolean; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [dirty, setDirty] = useState(false);
  const pos = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) * (ref.current!.width / r.width), y: (e.clientY - r.top) * (ref.current!.height / r.height) }; };
  const down = (e: React.PointerEvent) => { drawing.current = true; const c = ref.current!.getContext('2d')!; const { x, y } = pos(e); c.beginPath(); c.moveTo(x, y); ref.current!.setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent) => { if (!drawing.current) return; const c = ref.current!.getContext('2d')!; c.lineWidth = 2.5; c.lineCap = 'round'; c.strokeStyle = '#111827'; const { x, y } = pos(e); c.lineTo(x, y); c.stroke(); setDirty(true); };
  const up = () => { drawing.current = false; };
  const clear = () => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height); setDirty(false); };
  return (
    <div>
      <canvas ref={ref} width={600} height={220} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}
        className="h-40 w-full touch-none rounded-lg border-2 border-dashed border-slate-300 bg-white" aria-label={label} />
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={clear} className="rounded-md border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700">Effacer</button>
        <button type="button" disabled={!dirty || busy} onClick={() => onSave(ref.current!.toDataURL('image/png'))} className="inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><PenLine className="h-3.5 w-3.5" /> {busy ? 'Enregistrement…' : 'Valider cette signature'}</button>
      </div>
    </div>
  );
}

export function LeaseSignaturePanel({ contract, tenant, property, ownerName }: { contract: any; tenant: any; property: any; ownerName: string }) {
  const [sigs, setSigs] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const text = leaseText(contract, tenant, property, ownerName);

  const load = async () => { try { setSigs(await dossierService.signatures(contract.id)); setError(''); } catch (e: any) { setError(`${e.message} (la migration 0026 est-elle appliquée ?)`); } };
  useEffect(() => { load(); }, [contract.id]);

  const sign = async (role: 'owner' | 'tenant', png: string) => {
    setBusy(true);
    try {
      await dossierService.sign({ contract_id: contract.id, tenant_id: tenant?.id, property_id: contract.property_id, signer_role: role, signer_name: role === 'owner' ? ownerName : tenant?.full_name, signature_png: png, document_hash: await sha256(text) });
      await load();
    } catch (e: any) { await dialog.alert(e.message); } finally { setBusy(false); }
  };

  const done = (r: string) => sigs.find((s) => s.signer_role === r);
  const signedOpts = (): DossierOpts => ({
    title: 'CONTRAT DE BAIL SIGNÉ', code: property?.dh_code || contract.id.slice(0, 8), ownerName, subtitle: `${tenant?.full_name} — ${property?.title}`,
    sections: [
      { title: 'Conditions du bail', rows: text.split('\n').slice(1).map((l) => { const i = l.indexOf(':'); return (i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [l, '']) as [string, string]; }) },
      { title: 'Signatures électroniques', table: { head: ['Signataire', 'Rôle', 'Signé le', 'Empreinte SHA-256'], body: sigs.map((s) => [s.signer_name, s.signer_role === 'owner' ? 'Bailleur' : 'Locataire', stamp(s.signed_at), s.document_hash.slice(0, 24) + '…']) },
        images: sigs.map((s) => ({ src: s.signature_png, caption: `${s.signer_name} — ${stamp(s.signed_at)}` })) },
    ],
  });  const printSigned = () => printDossier(signedOpts());
  const pdfSigned = () => downloadDossierPdf(signedOpts()).catch((e) => dialog.alert(`PDF impossible : ${e.message}`));


  return (
    <div className="space-y-4">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      <p className="text-xs text-slate-500">Loyer {formatFCFA(contract.rent_amount)} · chaque signature est enregistrée avec l'heure du serveur et l'empreinte (SHA-256) des conditions ci-dessus ; elle ne peut plus être modifiée ni supprimée. Il s'agit d'une signature électronique simple, à faire en présence des deux parties.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {(['owner', 'tenant'] as const).map((role) => {
          const s = done(role);
          const who = role === 'owner' ? `Bailleur — ${ownerName}` : `Locataire — ${tenant?.full_name}`;
          return (
            <div key={role} className="rounded-lg border border-slate-200 p-3">
              <p className="mb-2 text-sm font-semibold text-ink">{who}</p>
              {s ? (<><img src={s.signature_png} alt="" className="h-24 rounded border border-slate-100 bg-white" /><p className="mt-1 text-xs text-emerald-700">Signé le {stamp(s.signed_at)}</p></>)
                : <Pad busy={busy} label={`Signature de ${who}`} onSave={(png) => sign(role, png)} />}
            </div>
          );
        })}
      </div>
      {sigs.length > 0 && <div className="flex flex-wrap gap-2"><button onClick={pdfSigned} className="inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-3 py-2 text-xs font-semibold text-white hover:bg-brand-700"><Download className="h-3.5 w-3.5" /> Télécharger le bail signé (PDF)</button><button onClick={printSigned} className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Printer className="h-3.5 w-3.5" /> Imprimer</button></div>}
    </div>
  );
}
