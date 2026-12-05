import React, { useEffect, useMemo, useState } from 'react';
import { BellRing, MessageCircle, MessageSquare } from 'lucide-react';
import { contractService } from '../../../services/contracts/contractService';
import { paymentService } from '../../../services/payments/paymentService';
import { makeCollection } from '../../../services/collection/collection';
import { getSupabase } from '../../../services/supabase/client';
import { useAuth } from '../../../contexts/AuthContext';
import { useGeo } from '../../../contexts/GeoContext';
import type { Contract, Payment, PaymentReminder } from '../../../types';
import { computeRentStatuses, reminderMessage, whatsappLink, smsLink, type RentStatus, type ReminderKind } from '../../../lib/reminders';
import { Badge } from '../../../components/ui/Badge';
import { EmptyState } from '../../../components/ui/EmptyState';
import { PageHeader, Panel, fieldClass, labelClass } from './shared';

const reminderLog = makeCollection<PaymentReminder>('payment_reminders', 'loyerpro_data_reminders');
const KIND_LABEL: Record<ReminderKind, string> = { late: 'En retard', due: "À payer aujourd'hui", upcoming: 'À venir' };

export function RemindersPage() {
  const { profile } = useAuth();
  const { formatPrice } = useGeo();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [log, setLog] = useState<PaymentReminder[]>([]);
  const [autoEmail, setAutoEmail] = useState(Boolean(profile?.auto_email_reminders));
  const [days, setDays] = useState(String(profile?.reminder_days_before ?? 3));
  const [notice, setNotice] = useState('');
  const [caps, setCaps] = useState<{ sms: boolean; whatsapp: boolean }>({ sms: false, whatsapp: false });
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([contractService.getMyContracts(), paymentService.getMyPayments()])
      .then(([c, p]) => { setContracts(c); setPayments(p); })
      .catch((e) => setError(e.message));
    reminderLog.list().then(setLog).catch(() => undefined);
  }, []);
  useEffect(() => {
    (async () => {
      try {
        const { data } = (await getSupabase()?.auth.getSession()) || { data: { session: null } };
        const t = data.session?.access_token;
        if (!t) return;
        const r = await fetch('/api/messages/capabilities', { headers: { Authorization: `Bearer ${t}` } });
        if (r.ok) setCaps(await r.json());
      } catch { /* envoi automatique indisponible : lien manuel */ }
    })();
  }, []);
  useEffect(() => {
    setAutoEmail(Boolean(profile?.auto_email_reminders));
    setDays(String(profile?.reminder_days_before ?? 3));
  }, [profile?.auto_email_reminders, profile?.reminder_days_before]);

  const windowDays = Math.max(0, Math.min(15, Number(days) || 3));
  const statuses = useMemo(() => computeRentStatuses(contracts, payments, windowDays), [contracts, payments, windowDays]);
  const toRemind = statuses.filter((s) => s.kind).sort((a, b) => b.daysLate - a.daysLate);
  const paidCount = statuses.filter((s) => !s.kind && s.daysUntil === 0 && s.daysLate === 0).length;

  const sentThisMonth = (s: RentStatus) => log.filter((l) => l.contract_id === s.contract.id && l.period_month === s.period);

  const send = async (s: RentStatus, channel: 'whatsapp' | 'sms') => {
    const t = s.contract.tenant;
    if (!t?.phone || !s.kind) return;
    const text = reminderMessage({
      tenantName: t.full_name,
      ownerName: profile?.full_name || 'Votre bailleur',
      amount: formatPrice(s.contract.rent_amount),
      dueDate: s.dueDate,
      kind: s.kind,
      daysLate: s.daysLate,
      propertyTitle: s.contract.property?.title,
    });
    setError(''); setNotice('');
    if (caps[channel]) {
      // Envoi direct par Daheemo (Twilio), sans ouvrir d'application.
      try {
        const { data } = (await getSupabase()?.auth.getSession()) || { data: { session: null } };
        const r = await fetch('/api/messages/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token}` },
          body: JSON.stringify({ tenant_id: t.id, channel, body: text }),
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return setError(j.error || "Envoi impossible.");
        setNotice(`Message ${channel === 'sms' ? 'SMS' : 'WhatsApp'} envoyé à ${t.full_name}.`);
      } catch { return setError('Envoi impossible : réseau indisponible.'); }
    } else {
      window.open(channel === 'whatsapp' ? whatsappLink(t.phone, text) : smsLink(t.phone, text), '_blank', 'noopener');
    }
    try {
      const row = await reminderLog.create({ contract_id: s.contract.id, tenant_id: t.id, channel, kind: s.kind, period_month: s.period, automatic: false });
      setLog((l) => [row, ...l]);
    } catch {
      /* le journal est facultatif */
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(''); setError('');
    const supabase = getSupabase();
    if (!supabase || !profile) return setError('Réglage disponible une fois connecté à la base de données.');
    const { error: err } = await supabase.from('profiles').update({ auto_email_reminders: autoEmail, reminder_days_before: windowDays }).eq('id', profile.id);
    if (err) setError(`${err.message} (la migration 0008 est-elle appliquée ?)`);
    else setNotice('Réglages enregistrés.');
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Rappels de loyer" description="Relancez vos locataires par WhatsApp ou SMS en un clic, et laissez Daheemo envoyer les e-mails automatiquement." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</div>}

      <form onSubmit={saveSettings}>
        <Panel title="Envoi automatique par e-mail">
          <p className="text-xs text-slate-500">Une fois par jour, Daheemo envoie un e-mail aux locataires qui ont une adresse e-mail : quelques jours avant l'échéance, le jour même, puis en cas de retard (au plus un e-mail par type et par mois).</p>
          <div className="flex flex-wrap items-end gap-4">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={autoEmail} onChange={(e) => setAutoEmail(e.target.checked)} className="rounded text-brand-600" /> Activer les e-mails automatiques
            </label>
            <div>
              <label htmlFor="rem-days" className={labelClass}>Prévenir (jours avant)</label>
              <input id="rem-days" type="number" min="0" max="15" value={days} onChange={(e) => setDays(e.target.value)} className={fieldClass + ' w-28'} />
            </div>
            <button type="submit" className="h-10 rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">Enregistrer</button>
          </div>
        </Panel>
      </form>

      <div>
        <h2 className="mb-3 text-sm font-semibold text-slate-900">À relancer ce mois-ci ({toRemind.length}) <span className="font-normal text-slate-500">· {paidCount} loyer(s) déjà réglé(s) ou pas encore à relancer</span></h2>
        {toRemind.length === 0 ? (
          <EmptyState icon={BellRing} title="Aucun loyer à relancer" description="Les loyers impayés, échus ou proches de l'échéance apparaîtront ici." />
        ) : (
          <ul className="space-y-3">
            {toRemind.map((s) => {
              const t = s.contract.tenant;
              const done = sentThisMonth(s);
              return (
                <li key={s.contract.id} className="rounded-md border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{t?.full_name ?? 'Locataire'} <Badge variant={s.kind === 'late' ? 'danger' : s.kind === 'due' ? 'warning' : 'info'}>{KIND_LABEL[s.kind!]}{s.kind === 'late' ? ` · ${s.daysLate} j` : ''}</Badge></p>
                      <p className="text-xs text-slate-500">{s.contract.property?.title} · {formatPrice(s.contract.rent_amount)} · échéance le {s.dueDate.toLocaleDateString('fr-FR')}{t?.phone ? ` · ${t.phone}` : ''}</p>
                      {done.length > 0 && <p className="mt-1 text-[11px] text-slate-500">Déjà relancé : {done.map((d) => `${d.channel === 'email' ? 'e-mail' : d.channel} le ${new Date(d.created_at).toLocaleDateString('fr-FR')}`).join(', ')}</p>}
                    </div>
                    <div className="flex gap-2">
                      <button disabled={!t?.phone} onClick={() => send(s, 'whatsapp')} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"><MessageCircle className="h-4 w-4" />WhatsApp{caps.whatsapp ? ' (envoi direct)' : ''}</button>
                      <button disabled={!t?.phone} onClick={() => send(s, 'sms')} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"><MessageSquare className="h-4 w-4" />SMS{caps.sms ? ' (envoi direct)' : ''}</button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
