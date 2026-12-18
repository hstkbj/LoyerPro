/** Boîtes de dialogue de l'application (remplacent alert / confirm / prompt du navigateur). */
export interface DialogRequest {
  id: number;
  kind: 'confirm' | 'prompt' | 'alert';
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  defaultValue?: string;
  placeholder?: string;
  copyable?: boolean;
  resolve: (value: boolean | string | null) => void;
}

type Listener = (d: DialogRequest | null) => void;
let listener: Listener | null = null;
let seq = 0;
const queue: DialogRequest[] = [];
let current: DialogRequest | null = null;

const pump = () => {
  if (current || !queue.length) return;
  current = queue.shift()!;
  listener?.(current);
};

export const dialogHost = {
  attach(l: Listener) { listener = l; if (current) l(current); else pump(); return () => { if (listener === l) listener = null; }; },
  settle(id: number, value: boolean | string | null) {
    if (!current || current.id !== id) return;
    const c = current; current = null; listener?.(null); c.resolve(value); setTimeout(pump, 0);
  },
};

function open<T>(req: Omit<DialogRequest, 'id' | 'resolve'>): Promise<T> {
  return new Promise((resolve) => {
    queue.push({ ...req, id: ++seq, resolve: resolve as DialogRequest['resolve'] });
    pump();
  });
}

export const dialog = {
  /** Demande une confirmation. Résout `true` si l'utilisateur confirme. */
  confirm: (message: string, opts: { title?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean } = {}) =>
    open<boolean>({ kind: 'confirm', title: opts.title || 'Confirmation', message, confirmLabel: opts.confirmLabel || 'Confirmer', cancelLabel: opts.cancelLabel || 'Annuler', danger: opts.danger }).then(Boolean),
  /** Demande une saisie. Résout le texte, ou `null` si annulé. */
  prompt: (message: string, opts: { title?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string; copyable?: boolean } = {}) =>
    open<string | null>({ kind: 'prompt', title: opts.title || 'Saisie', message, defaultValue: opts.defaultValue, placeholder: opts.placeholder, confirmLabel: opts.confirmLabel || 'Valider', cancelLabel: 'Annuler', copyable: opts.copyable }),
  /** Affiche un message. */
  alert: (message: string, opts: { title?: string; danger?: boolean } = {}) =>
    open<boolean>({ kind: 'alert', title: opts.title || 'Information', message, confirmLabel: 'OK', danger: opts.danger }).then(() => undefined),
};
