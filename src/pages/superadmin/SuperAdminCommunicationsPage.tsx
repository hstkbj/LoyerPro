import React, { useCallback, useEffect, useState } from 'react';
import { Send, Mail, MessageSquare, MessageCircle, BellRing } from 'lucide-react';
import { adminFetch } from '../../services/admin/adminApi';
import { PageHeader, Panel, fieldClass, labelClass, dateFr } from '../dashboard/operations/shared';
import { dialog } from '../../lib/dialog';

type Channel = 'email' | 'sms' | 'whatsapp' | 'push';
const CHANNELS: { id: Channel; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'email', label: 'E-mail', icon: Mail },
  { id: 'sms', label: 'SMS', icon: MessageSquare },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { id: 'push', label: 'Notification push', icon: BellRing },
];
const AUDIENCES = [
  { id: 'all', label: 'Tous les propriétaires' },
];

interface Campaign { id: string; channel: Channel; audience: string; subject: string | null; body: string; total: number; sent: number; failed: number; created_at: string }
interface Log { id: string; channel: Channel; recipient: string; preview: string | null; status: 'sent' | 'failed'; error: string | null; created_at: string }

export function SuperAdminCommunicationsPage() {
  const [channel, setChannel] = useState<Channel>('email');
  const [audience, setAudience] = useState('all');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [url, setUrl] = useState('/dashboard');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);

  const load = useCallback(async () => {
    try {
      const h = await adminFetch<{ campaigns: Campaign[]; messages: Log[] }>('/api/admin/communications/history');
      setCampaigns(h.campaigns); setLogs(h.messages);
    } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const limit = channel === 'email' ? 5000 : 480;
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setNotice('');
    const aud = AUDIENCES.find((a) => a.id === audience)?.label.toLowerCase();
    if (!(await dialog.confirm(`Envoyer ce message (${CHANNELS.find((c) => c.id === channel)?.label}) à : ${aud} ?`, { danger: true }))) return;
    setBusy(true);
    try {
      const r = await adminFetch<{ total: number; sent: number; failed: number; firstError: string }>('/api/admin/communications/send', {
        method: 'POST', body: JSON.stringify({ channel, audience, subject, message, url }),
      });
      setNotice(`${r.sent} envoyé(s) sur ${r.total}${r.failed ? ` · ${r.failed} échec(s)${r.firstError ? ` (${r.firstError})` : ''}` : ''}.`);
      if (r.sent) setMessage('');
      load();
    } catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Communications" description="Écrivez à vos propriétaires et agences par e-mail, SMS, WhatsApp ou notification push. Configurez les canaux dans « Intégrations »." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</div>}

      <form onSubmit={send}>
        <Panel title="Nouveau message">
          <div role="tablist" aria-label="Canal" className="flex flex-wrap gap-2">
            {CHANNELS.map((c) => {
              const Icon = c.icon;
              return (
                <button key={c.id} type="button" role="tab" aria-selected={channel === c.id} onClick={() => setChannel(c.id)}
                  className={`inline-flex h-9 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors ${channel === c.id ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
                  <Icon className="h-4 w-4" /> {c.label}
                </button>
              );
            })}
          </div>
          <div>
            <label htmlFor="c-aud" className={labelClass}>Destinataires</label>
            <select id="c-aud" className={fieldClass} value={audience} onChange={(e) => setAudience(e.target.value)}>
              {AUDIENCES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
          </div>
          {(channel === 'email' || channel === 'push') && (
            <div>
              <label htmlFor="c-sub" className={labelClass}>{channel === 'email' ? 'Objet' : 'Titre'}</label>
              <input id="c-sub" className={fieldClass} value={subject} maxLength={150} onChange={(e) => setSubject(e.target.value)} required={channel === 'email'} />
            </div>
          )}
          <div>
            <label htmlFor="c-msg" className={labelClass}>Message</label>
            <textarea id="c-msg" rows={5} maxLength={limit} required value={message} onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20" />
            <p className="mt-1 text-right text-[11px] text-slate-500">{message.length}/{limit}</p>
          </div>
          {channel === 'push' && (
            <div>
              <label htmlFor="c-url" className={labelClass}>Page ouverte au clic</label>
              <input id="c-url" className={fieldClass} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="/dashboard" />
            </div>
          )}
          {channel === 'whatsapp' && (
            <p className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">WhatsApp n'autorise les messages libres que dans les 24 h suivant la dernière réponse du destinataire. Au-delà, un modèle approuvé par WhatsApp est nécessaire ; sinon l'envoi échouera.</p>
          )}
          <button type="submit" disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-md bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
            <Send className="h-4 w-4" /> {busy ? 'Envoi…' : 'Envoyer'}
          </button>
        </Panel>
      </form>

      <Panel title="Campagnes récentes">
        {campaigns.length === 0 ? <p className="text-xs text-slate-500">Aucune campagne envoyée.</p> : (
          <div className="overflow-x-auto">
            <table className="min-w-[680px] w-full text-left text-xs">
              <thead className="text-slate-500"><tr><th className="p-2">Date</th><th className="p-2">Canal</th><th className="p-2">Message</th><th className="p-2">Envoyés</th><th className="p-2">Échecs</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {campaigns.map((c) => (
                  <tr key={c.id}><td className="p-2 whitespace-nowrap">{dateFr(c.created_at)}</td><td className="p-2">{c.channel}</td><td className="max-w-xs truncate p-2" title={c.body}>{c.subject || c.body}</td><td className="p-2 font-semibold text-emerald-700">{c.sent}/{c.total}</td><td className={`p-2 ${c.failed ? 'font-semibold text-rose-600' : 'text-slate-400'}`}>{c.failed}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="Journal des envois">
        {logs.length === 0 ? <p className="text-xs text-slate-500">Aucun envoi enregistré.</p> : (
          <div className="overflow-x-auto">
            <table className="min-w-[680px] w-full text-left text-xs">
              <thead className="text-slate-500"><tr><th className="p-2">Date</th><th className="p-2">Canal</th><th className="p-2">Destinataire</th><th className="p-2">Statut</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id}><td className="p-2 whitespace-nowrap">{new Date(l.created_at).toLocaleString('fr-FR')}</td><td className="p-2">{l.channel}</td><td className="p-2">{l.recipient}</td>
                    <td className="p-2">{l.status === 'sent' ? <span className="font-semibold text-emerald-700">Envoyé</span> : <span className="font-semibold text-rose-600" title={l.error || ''}>Échec{l.error ? ` – ${l.error.slice(0, 60)}` : ''}</span>}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
