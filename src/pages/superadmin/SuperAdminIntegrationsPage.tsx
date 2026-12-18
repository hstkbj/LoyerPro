import React, { useCallback, useEffect, useState } from 'react';
import { Mail, MessageSquare, BellRing, CheckCircle2, CircleAlert, Loader2 } from 'lucide-react';
import { adminFetch } from '../../services/admin/adminApi';
import { PageHeader, Panel, fieldClass, labelClass } from '../dashboard/operations/shared';
import { dialog } from '../../lib/dialog';

type Status = {
  smtp: { configured: boolean; source: string; host: string; port: number; user: string; pass_set: boolean; from_email: string; from_name: string };
  twilio: { configured: boolean; source: string; account_sid: string; auth_token_set: boolean; sms_from: string; messaging_service_sid: string; whatsapp_from: string; default_country_code: string; sms_ready: boolean; whatsapp_ready: boolean };
  push: { configured: boolean; source: string; vapid_public: string; vapid_private_set: boolean; subject: string; subscriptions: number };
};

const SOURCE: Record<string, string> = { database: 'configuré ici', env: 'variables Vercel', none: 'non configuré' };

function State({ ok, source }: { ok: boolean; source: string }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5" /> Actif · {SOURCE[source]}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
      <CircleAlert className="h-3.5 w-3.5" /> À configurer
    </span>
  );
}

const primary = 'inline-flex h-10 items-center justify-center gap-2 rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50';
const secondary = 'inline-flex h-10 items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';

export function SuperAdminIntegrationsPage() {
  const [st, setSt] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');

  const [smtp, setSmtp] = useState({ host: '', port: '587', user: '', pass: '', from_email: '', from_name: '' });
  const [testMail, setTestMail] = useState('');
  const [tw, setTw] = useState({ account_sid: '', auth_token: '', sms_from: '', messaging_service_sid: '', whatsapp_from: '', default_country_code: '229' });
  const [testPhone, setTestPhone] = useState('');
  const [push, setPush] = useState({ subject: '' });

  const load = useCallback(async () => {
    try {
      const s = await adminFetch<Status>('/api/admin/integrations');
      setSt(s);
      setSmtp((v) => ({ ...v, host: s.smtp.host, port: String(s.smtp.port), user: s.smtp.user, from_email: s.smtp.from_email, from_name: s.smtp.from_name, pass: '' }));
      setTw((v) => ({ ...v, account_sid: s.twilio.account_sid, sms_from: s.twilio.sms_from, messaging_service_sid: s.twilio.messaging_service_sid, whatsapp_from: s.twilio.whatsapp_from, default_country_code: s.twilio.default_country_code, auth_token: '' }));
      setPush({ subject: s.push.subject });
    } catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (name: string, fn: () => Promise<string | void>) => {
    setBusy(name); setError(''); setNotice('');
    try { const msg = await fn(); if (msg) setNotice(msg); await load(); }
    catch (e: any) { setError(e.message); }
    finally { setBusy(''); }
  };
  const save = (key: 'smtp' | 'twilio' | 'push', body: object) => adminFetch(`/api/admin/integrations/${key}`, { method: 'PUT', body: JSON.stringify(body) }).then(() => 'Réglages enregistrés.');

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title="Intégrations" description="E-mail (SMTP), SMS et WhatsApp (Twilio), notifications push. Les secrets sont stockés côté serveur et ne sont jamais réaffichés." />
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
      {notice && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</div>}
      {!st && !error && <p className="text-sm text-slate-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Chargement…</p>}

      {st && (
        <>
          {/* SMTP */}
          <form onSubmit={(e) => { e.preventDefault(); run('smtp', () => save('smtp', { ...smtp, port: Number(smtp.port) })); }}>
            <Panel title="E-mail (SMTP)">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Mail className="h-4 w-4 text-brand-600" /> Envoi des e-mails Daheemo</p>
                <State ok={st.smtp.configured} source={st.smtp.source} />
              </div>
              <p className="text-xs text-slate-500">Fournisseurs courants : Brevo (smtp-relay.brevo.com, 587), Gmail (smtp.gmail.com, 587, mot de passe d'application), SendGrid, Mailgun, OVH.</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2"><label className={labelClass} htmlFor="s-host">Serveur</label><input id="s-host" className={fieldClass} value={smtp.host} onChange={(e) => setSmtp({ ...smtp, host: e.target.value })} placeholder="smtp-relay.brevo.com" /></div>
                <div><label className={labelClass} htmlFor="s-port">Port</label><input id="s-port" className={fieldClass} inputMode="numeric" value={smtp.port} onChange={(e) => setSmtp({ ...smtp, port: e.target.value })} /></div>
                <div><label className={labelClass} htmlFor="s-user">Identifiant</label><input id="s-user" className={fieldClass} autoComplete="off" value={smtp.user} onChange={(e) => setSmtp({ ...smtp, user: e.target.value })} /></div>
                <div className="sm:col-span-2"><label className={labelClass} htmlFor="s-pass">Mot de passe {st.smtp.pass_set && <span className="font-normal normal-case text-emerald-700">(enregistré – laisser vide pour le conserver)</span>}</label><input id="s-pass" type="password" autoComplete="new-password" className={fieldClass} value={smtp.pass} onChange={(e) => setSmtp({ ...smtp, pass: e.target.value })} /></div>
                <div className="sm:col-span-2"><label className={labelClass} htmlFor="s-from">Adresse d'expédition</label><input id="s-from" type="email" className={fieldClass} value={smtp.from_email} onChange={(e) => setSmtp({ ...smtp, from_email: e.target.value })} placeholder="no-reply@daheemo.com" /></div>
                <div><label className={labelClass} htmlFor="s-name">Nom affiché</label><input id="s-name" className={fieldClass} value={smtp.from_name} onChange={(e) => setSmtp({ ...smtp, from_name: e.target.value })} /></div>
              </div>
              <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
                <button type="submit" disabled={busy === 'smtp'} className={primary}>Enregistrer</button>
                <div className="flex items-end gap-2">
                  <div><label className={labelClass} htmlFor="s-test">E-mail de test</label><input id="s-test" type="email" className={fieldClass + ' w-56'} value={testMail} onChange={(e) => setTestMail(e.target.value)} placeholder="votre@email.com" /></div>
                  <button type="button" disabled={busy === 'smtp-test'} className={secondary} onClick={() => run('smtp-test', async () => (await adminFetch('/api/admin/integrations/smtp/test', { method: 'POST', body: JSON.stringify({ to: testMail }) })).message)}>Tester</button>
                </div>
              </div>
            </Panel>
          </form>

          {/* Twilio */}
          <form onSubmit={(e) => { e.preventDefault(); run('tw', () => save('twilio', tw)); }}>
            <Panel title="SMS & WhatsApp (Twilio)">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900"><MessageSquare className="h-4 w-4 text-brand-600" /> Envoi de SMS et de messages WhatsApp</p>
                <div className="flex gap-2">
                  <State ok={st.twilio.sms_ready} source={st.twilio.source} />
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-500">
                Compte Twilio : Console → Account SID et Auth Token. Pour WhatsApp, utilisez d'abord le « sandbox » Twilio (+1 415 523 8886) ; en production, un numéro WhatsApp Business approuvé est nécessaire, et les messages initiés par vous doivent utiliser des modèles approuvés par WhatsApp (hors fenêtre de 24 h après réponse du client).
                SMS : {st.twilio.sms_ready ? 'prêt' : 'incomplet'} · WhatsApp : {st.twilio.whatsapp_ready ? 'prêt' : 'incomplet'}.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><label className={labelClass} htmlFor="t-sid">Account SID</label><input id="t-sid" className={fieldClass} autoComplete="off" value={tw.account_sid} onChange={(e) => setTw({ ...tw, account_sid: e.target.value })} placeholder="ACxxxxxxxx…" /></div>
                <div><label className={labelClass} htmlFor="t-tok">Auth Token {st.twilio.auth_token_set && <span className="font-normal normal-case text-emerald-700">(enregistré – vide = conservé)</span>}</label><input id="t-tok" type="password" autoComplete="new-password" className={fieldClass} value={tw.auth_token} onChange={(e) => setTw({ ...tw, auth_token: e.target.value })} /></div>
                <div><label className={labelClass} htmlFor="t-sms">Numéro expéditeur SMS</label><input id="t-sms" className={fieldClass} value={tw.sms_from} onChange={(e) => setTw({ ...tw, sms_from: e.target.value })} placeholder="+1555…" /></div>
                <div><label className={labelClass} htmlFor="t-ms">ou Messaging Service SID</label><input id="t-ms" className={fieldClass} value={tw.messaging_service_sid} onChange={(e) => setTw({ ...tw, messaging_service_sid: e.target.value })} placeholder="MGxxxxxxxx…" /></div>
                <div><label className={labelClass} htmlFor="t-wa">Numéro expéditeur WhatsApp</label><input id="t-wa" className={fieldClass} value={tw.whatsapp_from} onChange={(e) => setTw({ ...tw, whatsapp_from: e.target.value })} placeholder="+14155238886" /></div>
                <div><label className={labelClass} htmlFor="t-cc">Indicatif par défaut</label><input id="t-cc" className={fieldClass} inputMode="numeric" value={tw.default_country_code} onChange={(e) => setTw({ ...tw, default_country_code: e.target.value })} /></div>
              </div>
              <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
                <button type="submit" disabled={busy === 'tw'} className={primary}>Enregistrer</button>
                <div className="flex flex-wrap items-end gap-2">
                  <div><label className={labelClass} htmlFor="t-test">Numéro de test</label><input id="t-test" className={fieldClass + ' w-52'} value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="+229 01 97 00 00 00" /></div>
                  {(['sms', 'whatsapp'] as const).map((ch) => (
                    <button key={ch} type="button" disabled={busy === 'tw-' + ch} className={secondary} onClick={() => run('tw-' + ch, async () => (await adminFetch('/api/admin/integrations/twilio/test', { method: 'POST', body: JSON.stringify({ to: testPhone, channel: ch }) })).message)}>
                      Test {ch === 'sms' ? 'SMS' : 'WhatsApp'}
                    </button>
                  ))}
                </div>
              </div>
            </Panel>
          </form>

          {/* Push */}
          <form onSubmit={(e) => { e.preventDefault(); run('push', () => save('push', push)); }}>
            <Panel title="Notifications push">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-semibold text-slate-900"><BellRing className="h-4 w-4 text-brand-600" /> Notifications sur navigateur et téléphone</p>
                <State ok={st.push.configured} source={st.push.source} />
              </div>
              <p className="text-xs leading-relaxed text-slate-500">
                Les propriétaires activent les notifications avec la cloche de leur tableau de bord. Appareils abonnés : <strong className="text-slate-900">{st.push.subscriptions}</strong>.
                Sur iPhone, l'application doit d'abord être ajoutée à l'écran d'accueil.
              </p>
              {st.push.configured && <p className="break-all rounded-lg bg-slate-50 p-2 font-mono text-[11px] text-slate-600">Clé publique : {st.push.vapid_public}</p>}
              <div>
                <label className={labelClass} htmlFor="p-sub">Contact (VAPID)</label>
                <input id="p-sub" className={fieldClass} value={push.subject} onChange={(e) => setPush({ subject: e.target.value })} placeholder="mailto:contact@daheemo.com" />
              </div>
              <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-4">
                <button type="submit" disabled={busy === 'push'} className={primary}>Enregistrer</button>
                <button type="button" disabled={busy === 'keys'} className={secondary} onClick={async () => {
                  if (st.push.configured && !(await dialog.confirm('Générer de nouvelles clés désabonne tous les appareils actuels. Continuer ?', { danger: true }))) return;
                  run('keys', async () => { await adminFetch('/api/admin/push/generate-keys', { method: 'POST' }); return 'Nouvelles clés générées. Les utilisateurs peuvent activer les notifications.'; });
                }}>{st.push.configured ? 'Régénérer les clés' : 'Générer les clés'}</button>
              </div>
            </Panel>
          </form>
        </>
      )}
    </div>
  );
}
