import React, { useEffect, useState } from 'react';
import { ShieldCheck, ShieldOff } from 'lucide-react';
import { getSupabase } from '../../services/supabase/client';
import { Panel } from '../../pages/dashboard/operations/shared';
import { dialog } from '../../lib/dialog';

const input = 'w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500';
const label = 'mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500';
const primary = 'inline-flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60';
const secondary = 'inline-flex items-center gap-2 rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60';

/** Mot de passe + double authentification (application d'authentification, code à 6 chiffres). */
export function AccountSecurityPanel() {
  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);

  const [factorId, setFactorId] = useState<string | null>(null); // facteur actif
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    const sb = getSupabase();
    if (!sb) return;
    const { data } = await sb.auth.mfa.listFactors();
    setFactorId(data?.totp?.find((f) => f.status === 'verified')?.id ?? null);
  };
  useEffect(() => { refresh(); }, []);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.length < 6) { await dialog.alert('Le mot de passe doit contenir au moins 6 caractères.'); return; }
    if (pwd !== pwd2) { await dialog.alert('Les deux mots de passe ne correspondent pas.'); return; }
    const sb = getSupabase();
    if (!sb) return;
    setPwdBusy(true);
    const { error } = await sb.auth.updateUser({ password: pwd });
    setPwdBusy(false);
    if (error) { await dialog.alert(error.message); return; }
    setPwd(''); setPwd2('');
    await dialog.alert('Mot de passe modifié.');
  };

  const startEnroll = async () => {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    // Nettoie d'éventuelles tentatives inachevées.
    const { data: list } = await sb.auth.mfa.listFactors();
    for (const f of (list?.all ?? []).filter((x) => x.status === 'unverified')) await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Daheemo ${Date.now()}` });
    setBusy(false);
    if (error || !data) { await dialog.alert(error?.message || "Activation impossible pour le moment."); return; }
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    setCode('');
  };

  const confirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || !enroll) return;
    setBusy(true);
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: enroll.id, code: code.replace(/\s/g, '') });
    setBusy(false);
    if (error) { await dialog.alert('Code incorrect. Vérifiez l’heure de votre téléphone et réessayez.'); return; }
    setEnroll(null);
    await refresh();
    await dialog.alert('Double authentification activée. Un code vous sera demandé à chaque connexion.');
  };

  const cancelEnroll = async () => {
    const sb = getSupabase();
    if (sb && enroll) await sb.auth.mfa.unenroll({ factorId: enroll.id });
    setEnroll(null);
  };

  const disable = async () => {
    if (!factorId) return;
    if (!(await dialog.confirm('Désactiver la double authentification ? Votre compte sera moins protégé.'))) return;
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    const { error } = await sb.auth.mfa.unenroll({ factorId });
    setBusy(false);
    if (error) { await dialog.alert(error.message); return; }
    await refresh();
  };

  return (
    <>
      <form onSubmit={changePassword}>
        <Panel title="Mot de passe">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className={label}>Nouveau mot de passe</label><input type="password" className={input} value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="new-password" /></div>
            <div><label className={label}>Confirmer</label><input type="password" className={input} value={pwd2} onChange={(e) => setPwd2(e.target.value)} autoComplete="new-password" /></div>
          </div>
          <button type="submit" className={primary} disabled={pwdBusy || !pwd}>{pwdBusy ? 'Modification…' : 'Changer le mot de passe'}</button>
        </Panel>
      </form>

      <Panel title="Double authentification">
        {factorId ? (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700"><ShieldCheck className="h-4 w-4" /> Activée : un code est demandé à chaque connexion.</p>
            <button type="button" className={secondary} onClick={disable} disabled={busy}><ShieldOff className="h-4 w-4" /> Désactiver</button>
          </div>
        ) : enroll ? (
          <form onSubmit={confirmEnroll} className="space-y-4">
            <ol className="list-decimal space-y-1 pl-5 text-xs text-slate-600">
              <li>Installez une application d'authentification (Google Authenticator, Microsoft Authenticator, Authy…).</li>
              <li>Scannez ce QR code, ou saisissez la clé ci-dessous.</li>
              <li>Entrez le code à 6 chiffres affiché pour confirmer.</li>
            </ol>
            <img src={enroll.qr} alt="QR code de double authentification" className="h-40 w-40 rounded-md border border-slate-200 bg-white p-2" />
            <p className="break-all rounded-md bg-slate-50 p-2 font-mono text-xs text-slate-700">{enroll.secret}</p>
            <div><label className={label}>Code à 6 chiffres</label><input className={input} inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" /></div>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={primary} disabled={busy || code.replace(/\s/g, '').length < 6}>Activer</button>
              <button type="button" className={secondary} onClick={cancelEnroll}>Annuler</button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">Ajoutez une seconde étape à la connexion : un code temporaire généré par votre téléphone, en plus du mot de passe.</p>
            <button type="button" className={primary} onClick={startEnroll} disabled={busy}><ShieldCheck className="h-4 w-4" /> Activer la double authentification</button>
          </div>
        )}
      </Panel>
    </>
  );
}
