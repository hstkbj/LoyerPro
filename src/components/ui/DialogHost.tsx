import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { dialogHost, type DialogRequest } from '../../lib/dialog';

/** À monter une seule fois : affiche les popups demandées par `dialog.confirm / prompt / alert`. */
export function DialogHost() {
  const [req, setReq] = useState<DialogRequest | null>(null);
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => dialogHost.attach(setReq), []);
  useEffect(() => {
    if (!req) return;
    setValue(req.defaultValue || '');
    const t = setTimeout(() => (req.kind === 'prompt' ? inputRef.current?.select() : okRef.current?.focus()), 30);
    return () => clearTimeout(t);
  }, [req]);

  const cancel = () => req && dialogHost.settle(req.id, req.kind === 'prompt' ? null : false);
  const ok = () => req && dialogHost.settle(req.id, req.kind === 'prompt' ? value : true);

  useEffect(() => {
    if (!req) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!req) return null;
  const Icon = req.danger ? AlertTriangle : Info;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4" role="presentation">
      <div className="fixed inset-0 bg-slate-900/60" onClick={cancel} />
      <div role={req.kind === 'alert' ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="dlg-title" aria-describedby="dlg-msg"
        className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${req.danger ? 'bg-rose-50 text-rose-600' : 'bg-brand-50 text-brand-600'}`}><Icon className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <h2 id="dlg-title" className="font-display text-base font-bold text-slate-900">{req.title}</h2>
            {req.message && <p id="dlg-msg" className="mt-1 whitespace-pre-line break-words text-sm text-slate-600">{req.message}</p>}
            {req.kind === 'prompt' && (
              <input ref={inputRef} value={value} placeholder={req.placeholder} readOnly={req.copyable}
                onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ok(); }}
                className="mt-3 h-10 w-full rounded-lg border border-slate-300 px-3 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20" />
            )}
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          {req.kind !== 'alert' && <button type="button" onClick={cancel} className="h-10 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">{req.cancelLabel}</button>}
          <button ref={okRef} type="button" onClick={ok} className={`h-10 rounded-lg px-4 text-sm font-semibold text-white ${req.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-brand-600 hover:bg-brand-700'}`}>{req.confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
