import React, { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { MoneyInput } from '../ui/MoneyInput';
import { fieldClass, labelClass } from '../../pages/dashboard/operations/shared';
import { pilothService, type TenantContractRow, type ReceiptRow } from '../../services/piloth/pilothService';
import { PAYMENT_KINDS, fcfa, monthLabel, monthsSince, currentPeriod, type PaymentKind } from '../../lib/rentMonths';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  tenantName: string;
  contract: TenantContractRow | null;
  onDone: (receipts: ReceiptRow[]) => void;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

/** « Enregistrer un paiement » : type, montants, un ou plusieurs mois, puis « Valider le paiement » → quittances automatiques. */
export function RecordPaymentModal({ isOpen, onClose, tenantName, contract, onDone }: Props) {
  const [kind, setKind] = useState<PaymentKind>('rent');
  const [label, setLabel] = useState('');
  const [paidByMonth, setPaidByMonth] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<Record<string, string>>({}); // période -> montant (chiffres)
  const [shared, setShared] = useState('');
  const [date, setDate] = useState(todayIso());
  const [method, setMethod] = useState('especes');
  const [reference, setReference] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<ReceiptRow[] | null>(null);

  const months = useMemo(() => (contract ? monthsSince(contract.start_date) : []), [contract]);
  const rent = contract?.rent_amount || 0;

  useEffect(() => {
    if (!isOpen || !contract) return;
    setKind('rent'); setLabel(''); setSelected({}); setShared(''); setDate(todayIso()); setMethod('especes'); setReference('');
    setError(''); setDone(null);
    pilothService.rentPaidByMonth(contract.contract_id).then(setPaidByMonth).catch(() => setPaidByMonth({}));
  }, [isOpen, contract]);

  const remaining = (p: string) => Math.max(0, rent - (paidByMonth[p] || 0));

  const toggle = (p: string) => {
    setSelected((cur) => {
      const next = { ...cur };
      if (p in next) delete next[p];
      else next[p] = kind === 'rent' ? String(remaining(p)) : shared;
      return next;
    });
  };

  const changeKind = (k: PaymentKind) => {
    setKind(k); setSelected({}); setShared('');
  };

  const applyShared = (raw: string) => {
    setShared(raw);
    setSelected((cur) => Object.fromEntries(Object.keys(cur).map((p) => [p, raw])));
  };

  const total = Object.keys(selected).reduce((a, p) => a + (Number(selected[p]) || 0), 0);
  const periods = Object.keys(selected).sort();

  const submit = async () => {
    if (!contract) return;
    setError('');
    if (!periods.length) return setError('Choisissez au moins un mois.');
    if (periods.some((p) => !(Number(selected[p]) > 0))) return setError('Indiquez un montant pour chaque mois choisi.');
    if (kind === 'other' && !label.trim()) return setError("Précisez l'objet du paiement.");
    setSaving(true);
    try {
      const receipts = await pilothService.recordPayments(
        contract.contract_id,
        periods.map((p) => ({ kind, period: p, amount: Number(selected[p]), ...(kind === 'other' ? { label: label.trim() } : {}) })),
        date, method, reference.trim() || undefined,
      );
      setDone(receipts);
      onDone(receipts);
    } catch (e: any) {
      setError(e?.message || "Le paiement n'a pas pu être enregistré.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Enregistrer un paiement" description={tenantName} maxWidth="xl">
      {!contract ? (
        <p className="py-6 text-center text-xs text-slate-500">Ce locataire n'a pas de contrat actif : créez d'abord son contrat.</p>
      ) : done ? (
        <div className="space-y-4 py-4 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
          <p className="text-sm font-semibold text-slate-900">{done.length} quittance{done.length > 1 ? 's' : ''} générée{done.length > 1 ? 's' : ''} automatiquement</p>
          <ul className="mx-auto max-w-sm space-y-1 text-left text-xs text-slate-600">
            {done.map((r) => <li key={r.id} className="flex justify-between border-b border-slate-100 py-1"><span>{r.number} · {monthLabel(r.period_month)}</span><b>{fcfa(r.amount)}</b></li>)}
          </ul>
          <Button onClick={onClose}>Fermer</Button>
        </div>
      ) : (
        <div className="space-y-5 pt-4">
          <div>
            <span className={labelClass}>Type de paiement</span>
            <div className="flex flex-wrap gap-2">
              {PAYMENT_KINDS.map((k) => (
                <button key={k.value} type="button" onClick={() => changeKind(k.value)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${kind === k.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}>
                  {k.label}
                </button>
              ))}
            </div>
            {kind === 'other' && (
              <input className={`${fieldClass} mt-2`} placeholder="À préciser (ex. caution, réparation…)" maxLength={80} value={label} onChange={(e) => setLabel(e.target.value)} />
            )}
          </div>

          {kind !== 'rent' && (
            <div>
              <label className={labelClass}>Montant pour chaque mois (FCFA)</label>
              <MoneyInput value={shared} onValueChange={applyShared} placeholder="ex. 12 000" className={fieldClass} />
            </div>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className={labelClass}>Mois concernés (depuis l'entrée du locataire)</span>
              {kind === 'rent' && <span className="text-[11px] text-slate-500">Loyer : {fcfa(rent)}</span>}
            </div>
            <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
              {[...months].reverse().map((p) => {
                const left = remaining(p);
                const settled = kind === 'rent' && left === 0;
                const on = p in selected;
                return (
                  <button key={p} type="button" disabled={settled} onClick={() => toggle(p)}
                    className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${settled ? 'cursor-not-allowed border-emerald-200 bg-emerald-50 text-emerald-700' : on ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 hover:border-slate-400'}`}>
                    <div className="flex items-center justify-between font-semibold">
                      <span className="capitalize">{monthLabel(p)}</span>
                      {(settled || on) && <Check className="h-3.5 w-3.5" />}
                    </div>
                    <div className="mt-0.5 text-[10px]">
                      {kind === 'rent' ? (settled ? 'Payé' : left < rent ? `Reste ${fcfa(left)}` : p === currentPeriod() ? 'En cours' : 'À payer') : 'Choisir'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {kind === 'rent' && periods.length > 0 && (
            <div className="space-y-2 rounded-lg bg-slate-50 p-3">
              {periods.map((p) => (
                <div key={p} className="flex items-center gap-3">
                  <span className="w-32 text-xs font-medium capitalize text-slate-700">{monthLabel(p)}</span>
                  <MoneyInput value={selected[p]} onValueChange={(v) => setSelected((c) => ({ ...c, [p]: v }))} className={fieldClass} />
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={labelClass}>Date du paiement</label>
              <input type="date" max={todayIso()} className={fieldClass} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className={labelClass}>Mode de paiement</label>
              <select className={fieldClass} value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="especes">Espèces</option>
                <option value="momo">Mobile Money</option>
                <option value="virement">Virement bancaire</option>
                <option value="cheque">Chèque</option>
              </select>
            </div>
          </div>
          <div>
            <label className={labelClass}>Référence (facultatif)</label>
            <input className={fieldClass} maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="N° de transaction, de chèque…" />
          </div>

          {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">{error}</div>}

          <div className="flex items-center justify-between border-t border-slate-100 pt-4">
            <div className="text-sm"><span className="text-slate-500">Total : </span><b className="text-slate-900">{fcfa(total)}</b></div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={onClose}>Annuler</Button>
              <Button onClick={submit} isLoading={saving} disabled={!periods.length}>Valider le paiement</Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
