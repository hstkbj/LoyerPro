import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { CheckCircle2, Info, Lock, MapPin, ShieldCheck, Upload } from 'lucide-react';
import { Logo } from '../../components/ui/Logo';
import { Button } from '../../components/ui/Button';
import { getSupabase } from '../../services/supabase/client';
import { fcfa } from '../../lib/rentMonths';

interface InviteInfo { invitation_id: string; label: string; rent_amount: number; remaining: number; owner_name: string; property_title: string; location: string }

const field = 'flex h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20';
const lbl = 'mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-700';
const ALLOWED = ['application/pdf', 'image/jpeg', 'image/png'];

/** Page publique ouverte depuis le lien personnel envoyé au locataire : le compte du locataire est créé automatiquement. */
export function InvitationPage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [password, setPassword] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [entering, setEntering] = useState(false);
  const [info, setInfo] = useState<InviteInfo | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'invalid' | 'done'>('loading');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [profession, setProfession] = useState('');
  const [moveIn, setMoveIn] = useState('');
  const [payOnline, setPayOnline] = useState(true);
  const [file, setFile] = useState<File | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    fetch(`/api/invitation/${encodeURIComponent(token)}`)
      .then(async (r) => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'invalid'); return j as InviteInfo; })
      .then((j) => { setInfo(j); setState(j.remaining > 0 ? 'ok' : 'invalid'); if (j.remaining <= 0) setError('Toutes les places de ce dossier sont déjà prises.'); })
      .catch((e) => { setError(e.message === 'invalid' ? '' : e.message); setState('invalid'); });
  }, [token]);

  const pick = (f: File | null) => {
    setError('');
    if (!f) return setFile(null);
    if (!ALLOWED.includes(f.type)) return setError('Pièce d\'identité : PDF, JPG ou PNG uniquement.');
    if (f.size > 5 * 1024 * 1024) return setError('Fichier trop lourd (5 Mo maximum).');
    setFile(f);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!info) return;
    setError('');
    if (fullName.trim().length < 3) return setError('Indiquez votre nom et prénom.');
    if (phone.replace(/\D/g, '').length < 8) return setError('Numéro de téléphone invalide.');
    if (password.length < 8) return setError('Choisissez un mot de passe de 8 caractères minimum.');
    if (!file) return setError("Ajoutez votre pièce d'identité.");
    if (!moveIn) return setError("Indiquez votre date d'entrée.");
    const supabase = getSupabase();
    if (!supabase) return setError('Service momentanément indisponible.');
    setBusy(true);
    try {
      const ext = file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg';
      const path = `pending/${info.invitation_id}/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from('tenant-documents').upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) throw new Error("Le dépôt de la pièce d'identité a échoué. Réessayez.");
      const r = await fetch(`/api/invitation/${encodeURIComponent(token)}/join`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ full_name: fullName, phone: `+229${phone.replace(/\D/g, '').replace(/^229/, '')}`, email, profession, move_in_date: moveIn, pay_online: payOnline, doc_path: path, password }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "L'envoi a échoué.");
      setLoginEmail(j.login_email || '');
      setState('done');
    } catch (err: any) {
      setError(err.message || "L'envoi a échoué.");
    } finally { setBusy(false); }
  };

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex justify-center"><Logo /></div>

        {state === 'loading' && <div className="h-48 animate-pulse rounded-xl bg-slate-200" />}

        {state === 'invalid' && (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <Lock className="mx-auto h-10 w-10 text-slate-400" />
            <h1 className="mt-3 text-lg font-bold text-slate-900">Lien indisponible</h1>
            <p className="mt-1 text-sm text-slate-500">{error || "Ce lien d'invitation n'est plus valide. Demandez-en un nouveau à votre bailleur."}</p>
          </div>
        )}

        {state === 'done' && (
          <div className="rounded-xl border border-emerald-200 bg-white p-8 text-center shadow-xs">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h1 className="mt-3 text-lg font-bold text-slate-900">Demande envoyée</h1>
            <p className="mt-1 text-sm text-slate-600">Votre compte Daheemo est créé. Votre bailleur va vérifier votre dossier ; en attendant, retrouvez votre logement et vos informations dans votre espace.</p>
            {error && <p className="mt-2 text-xs text-rose-700">{error}</p>}
            <Button size="lg" className="mt-5 w-full" isLoading={entering} onClick={async () => {
              setEntering(true); setError('');
              const r = await signIn(loginEmail, password);
              setEntering(false);
              if (r.error) return setError('Connexion impossible pour le moment. Utilisez « Se connecter » avec votre numéro et votre mot de passe.');
              navigate('/locataire');
            }}>Accédez à votre compte</Button>
            <p className="mt-3 text-[11px] text-slate-500">Plus tard : <Link to="/login" className="font-semibold text-brand-700 underline">Connexion</Link> avec votre numéro de téléphone et votre mot de passe.</p>
          </div>
        )}

        {state === 'ok' && info && (
          <>
            <div className="rounded-xl border border-brand-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-semibold text-brand-700"><Lock className="h-4 w-4" />Invitation de {info.owner_name}</div>
              <div className="mt-2 space-y-1.5 text-sm">
                <div className="font-bold text-slate-900">{info.label}</div>
                {info.property_title && <div className="text-slate-600">{info.property_title}</div>}
                {info.location && <div className="flex items-center gap-1 text-slate-500"><MapPin className="h-3.5 w-3.5" />{info.location}</div>}
                <div className="pt-1 text-slate-900">Loyer : <b>{fcfa(info.rent_amount)}</b> / mois</div>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">Ces informations sont verrouillées par votre bailleur.</p>
            </div>

            <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div><label className={lbl}>Nom et prénom</label><input className={field} value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" required /></div>
              <div>
                <label className={lbl}>Téléphone</label>
                <div className="flex">
                  <span className="inline-flex h-11 items-center rounded-l-lg border border-r-0 border-slate-300 bg-slate-100 px-3 text-sm font-semibold text-slate-600">+229</span>
                  <input className={`${field} rounded-l-none`} type="tel" inputMode="tel" placeholder="01 97 00 00 00" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel-national" required />
                </div>
              </div>
              <div><label className={lbl}>E-mail (facultatif)</label><input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
              <div>
                <label className={lbl}>Pièce d'identité (PDF, JPG, PNG)</label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-3 text-sm text-slate-600 hover:border-brand-600">
                  <Upload className="h-4 w-4" /><span className="truncate">{file ? file.name : 'Choisir un fichier (5 Mo max)'}</span>
                  <input type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => pick(e.target.files?.[0] || null)} />
                </label>
              </div>
              <div>
                <label className={lbl}>Mot de passe de votre compte</label>
                <input className={field} type="password" autoComplete="new-password" minLength={8} placeholder="8 caractères minimum" value={password} onChange={(e) => setPassword(e.target.value)} required />
                <p className="mt-1 text-[11px] text-slate-500">Votre compte est créé avec ces informations. Vous vous connectez ensuite avec votre numéro et ce mot de passe.</p>
              </div>
              <div><label className={lbl}>Profession</label><input className={field} value={profession} onChange={(e) => setProfession(e.target.value)} /></div>
              <div>
                <label className={`${lbl} flex items-center gap-1`}>Date d'entrée
                  <span title="Cette date permet de générer l'historique rétroactif de vos quittances" className="cursor-help text-slate-400"><Info className="h-3.5 w-3.5" /></span>
                </label>
                <input className={field} type="date" max={today} value={moveIn} onChange={(e) => setMoveIn(e.target.value)} required />
                <p className="mt-1 text-[11px] text-slate-500">Cette date permet de générer l'historique rétroactif de vos quittances.</p>
              </div>
              <label className="flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                <input type="checkbox" className="mt-0.5" checked={payOnline} onChange={(e) => setPayOnline(e.target.checked)} />
                <span>Je souhaite payer mon loyer en ligne : je recevrai des rappels avec le lien de paiement avant et après l'échéance.</span>
              </label>
              {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">{error}</div>}
              <Button type="submit" size="lg" className="w-full" isLoading={busy}>Rejoindre mon logement</Button>
            </form>
            <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500"><ShieldCheck className="h-3.5 w-3.5" />Sécurisé · Simple · Rapide en 2 minutes</p>
          </>
        )}
      </div>
    </div>
  );
}
