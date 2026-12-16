import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, MailCheck, Phone, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useGeo } from '../../contexts/GeoContext';
import { getSupabase } from '../../services/supabase/client';
import { Button } from '../../components/ui/Button';
import { Logo } from '../../components/ui/Logo';
import { Honeypot } from '../../components/ui/Honeypot';
import { Seo } from '../../components/seo/Seo';
import { checkSpam, createSpamGuard, recordSubmission } from '../../lib/antiSpam';
import { cleanReferralCode } from '../../lib/catalog';
import { fieldClass, labelClass } from '../dashboard/operations/shared';
import { DescribeStep, KindStep, LocationStep } from '../../components/piloth/PropertySteps';
import { PropertyLivePreview } from '../../components/piloth/PropertyLivePreview';
import { CURRENT_USAGES, MANAGEMENT_RATINGS, WISHES, describeErrors, emptyDraft, locationErrors, type PropertyDraft } from '../../lib/pilothCatalog';
import { pilothOnboarding, type Onboarding } from '../../services/piloth/pilothService';
import * as v from '../../lib/validation';

type Step = 'account' | 'kind' | 'describe' | 'location' | 'final' | 'confirm' | 'done';
const PROGRESS: Record<string, [number, string]> = {
  account: [1, 'Parlons de vous.'], kind: [2, 'Présentons votre bien.'], describe: [2, 'Décrivons votre bien.'],
  location: [2, 'Où se trouve votre bien ?'], final: [3, 'Quelques dernières informations.'],
};
const SUBTITLES: Record<string, string> = {
  account: 'Quelques informations pour créer votre espace propriétaire sécurisé.',
  kind: 'Décrivez-nous votre bien immobilier pour commencer à le gérer sur Piloth.',
  describe: 'Quelques détails pour mieux le gérer.',
  location: 'Aidez-nous à localiser facilement votre propriété.',
  final: 'Aidez-nous à mieux comprendre vos besoins.',
};

/** Inscription Piloth : compte, bien (adapté au type), préférences. Aperçu en direct. Aucun document exigé à l'inscription. */
export function PilothSignupPage() {
  const navigate = useNavigate();
  const { signUp } = useAuth();
  const { currentCountry, availableCountries } = useGeo();
  const [params] = useSearchParams();
  const guard = useMemo(() => createSpamGuard(), []);

  const [step, setStep] = useState<Step>('account');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [draft, setDraft] = useState<PropertyDraft>(() => emptyDraft(currentCountry.name, currentCountry.cities[0] || ''));
  const [usage, setUsage] = useState('');
  const [rating, setRating] = useState('');
  const [wishes, setWishes] = useState<string[]>([]);
  const [suggestion, setSuggestion] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [fe, setFe] = useState<v.Errors<'fullName' | 'phone' | 'email' | 'password'>>({});

  const country = availableCountries.find((c) => c.name === draft.country) || currentCountry;
  const first = fullName.trim().split(' ')[0] || '';

  const next = (to: Step) => { setError(''); setStep(to); window.scrollTo({ top: 0 }); };

  const validateAccount = () => {
    const errs = {
      fullName: v.fullName(fullName), phone: v.phone(phone), email: v.email(email), password: v.password(password),
    };
    setFe(errs);
    if (!v.isValid(errs)) return setError('Certains champs sont à corriger.');
    next('kind');
  };

  const submit = async () => {
    const spam = checkSpam({ guard, honeypotValue: honeypot, formKey: 'register', maxPerWindow: 3 });
    if (!spam.ok) { if (!spam.silent) setError(spam.message); return; }
    setLoading(true); setError('');
    const onboarding: Onboarding = { current_usage: usage, management_rating: rating, wishes, suggestion: suggestion.trim().slice(0, 1000) };
    const res = await signUp({
      email: email.trim(), password, fullName: fullName.trim(), phone: `+${country.phonePrefix.replace(/\D/g, '') || '229'}${phone.replace(/\D/g, '')}`,
      role: 'owner', country: draft.country, city: draft.city.trim(),
      referredBy: cleanReferralCode(params.get('ref') || '') || undefined,
    });
    if (res.error) { setLoading(false); return setError(res.error); }
    recordSubmission('register');

    if (res.requiresEmailConfirmation) {
      // Pas encore de session : le bien est gardé sur cet appareil et enregistré à la première connexion.
      pilothOnboarding.savePending(draft, onboarding);
      setLoading(false);
      return next('confirm');
    }
    try {
      const { data } = (await getSupabase()?.auth.getUser()) || { data: { user: null } };
      if (!data.user) throw new Error('session');
      await pilothOnboarding.createFromDraft(draft, data.user.id, onboarding);
      setLoading(false);
      next('done');
    } catch (e: any) {
      pilothOnboarding.savePending(draft, onboarding);
      setLoading(false);
      setError(`Votre compte est créé, mais le bien n'a pas pu être enregistré (${e?.message || 'erreur'}). Il sera réessayé à votre prochaine connexion.`);
    }
  };

  // ------------------------- écrans de fin -------------------------
  if (step === 'confirm') {
    return (
      <Shell>
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-brand-100"><MailCheck className="h-7 w-7 text-brand-600" /></div>
          <h1 className="text-lg font-bold text-slate-900">Vérifiez votre boîte mail</h1>
          <p className="text-sm text-slate-600">Cliquez sur le lien envoyé à <b>{email}</b>, puis connectez-vous : votre bien sera enregistré automatiquement.</p>
          <Link to="/login"><Button className="mt-2 w-full">Aller à la connexion</Button></Link>
        </div>
      </Shell>
    );
  }
  if (step === 'done') {
    return (
      <Shell>
        <div className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-xs">
          <CheckCircle2 className="mx-auto h-14 w-14 text-brand-600" />
          <h1 className="text-xl font-extrabold text-slate-900">Bienvenue sur Piloth{first ? `, ${first}` : ''} !</h1>
          <p className="text-sm text-slate-600">Votre espace est prêt. Il ne vous reste qu'une étape.</p>
          <div className="rounded-xl bg-brand-50 p-3 text-left text-xs text-slate-700">
            <b className="text-brand-700">Invitez vos locataires sur Piloth</b><br />Envoyez-leur simplement un lien par WhatsApp : un lien par catégorie de logements.
          </div>
          <Button className="w-full" onClick={() => navigate('/dashboard/invitations')}>Inviter mes locataires <ArrowRight className="ml-1.5 h-4 w-4" /></Button>
          <button onClick={() => navigate('/dashboard')} className="text-xs font-semibold text-brand-700 underline">Découvrir mon tableau de bord</button>
        </div>
      </Shell>
    );
  }

  const [num, title] = PROGRESS[step];
  const stepIndex = ['account', 'kind', 'describe', 'location', 'final'].indexOf(step);
  const back = () => { const order: Step[] = ['account', 'kind', 'describe', 'location', 'final']; if (stepIndex > 0) next(order[stepIndex - 1]); else navigate('/'); };

  return (
    <Shell>
      <Seo title="Créer mon espace Piloth" path="/register" noindex />
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
          <div className="flex items-center gap-3">
            <button onClick={back} aria-label="Retour" className="rounded p-1 text-slate-400 hover:text-slate-900"><ArrowLeft className="h-5 w-5" /></button>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(num / 3) * 100}%` }} /></div>
            <span className="text-xs font-semibold text-slate-500">{num}/3</span>
          </div>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-1 text-sm text-slate-500">{SUBTITLES[step]}</p>
          </div>

          {step === 'account' && (
            <div className="space-y-4">
              <Honeypot value={honeypot} onChange={setHoneypot} />
              <Field icon={User} label="Nom et prénom" error={fe.fullName}><input className={fieldClass} placeholder="Ex. Marc Ahouansou" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" /></Field>
              <Field icon={Phone} label="Téléphone WhatsApp" error={fe.phone}>
                <div className="flex"><span className="inline-flex h-10 items-center rounded-l-lg border border-r-0 border-slate-300 bg-slate-100 px-3 text-sm font-semibold text-slate-600">+{country.phonePrefix.replace(/\D/g, '') || '229'}</span>
                  <input className={`${fieldClass} rounded-l-none`} type="tel" inputMode="tel" placeholder="01 00 00 00 00" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel-national" /></div>
              </Field>
              <Field icon={Mail} label="Adresse e-mail" error={fe.email}><input className={fieldClass} type="email" placeholder="marc@email.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div><label className={labelClass}>Pays</label>
                  <select className={fieldClass} value={draft.country} onChange={(e) => { const c = availableCountries.find((x) => x.name === e.target.value); setDraft((d) => ({ ...d, country: e.target.value, city: c?.cities[0] || '' })); }}>
                    {availableCountries.map((c) => <option key={c.code} value={c.name}>{c.flag} {c.name}</option>)}
                  </select></div>
                <div><label className={labelClass}>Ville de résidence</label><input className={fieldClass} list="piloth-res-cities" placeholder="Ex. Cotonou" value={draft.city} onChange={(e) => setDraft((d) => ({ ...d, city: e.target.value }))} />
                  <datalist id="piloth-res-cities">{country.cities.map((c) => <option key={c} value={c} />)}</datalist></div>
              </div>
              <Field icon={Lock} label="Créez un mot de passe" error={fe.password}>
                <div className="relative"><input className={`${fieldClass} pr-10`} type={showPwd ? 'text' : 'password'} placeholder="8 caractères minimum" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
                  <button type="button" onClick={() => setShowPwd((s) => !s)} aria-label="Afficher le mot de passe" className="absolute right-3 top-2.5 text-slate-400">{showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
              </Field>
              <p className="flex items-center gap-1.5 rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-700"><ShieldCheck className="h-4 w-4" />Votre compte est 100 % sécurisé.</p>
            </div>
          )}

          {step === 'kind' && <KindStep draft={draft} setDraft={setDraft} />}
          {step === 'describe' && <DescribeStep draft={draft} setDraft={setDraft} />}
          {step === 'location' && <LocationStep draft={draft} setDraft={setDraft} countries={availableCountries.map((c) => c.name)} cities={country.cities} />}

          {step === 'final' && (
            <div className="space-y-6">
              <div>
                <span className={labelClass}>1. À quoi sert votre bien aujourd'hui ?</span>
                <div className="mt-2 flex flex-wrap gap-2">{CURRENT_USAGES.map((u) => (
                  <button key={u.id} type="button" onClick={() => setUsage(u.id)} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${usage === u.id ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-300 text-slate-600'}`}>{u.label}</button>
                ))}</div>
              </div>
              <div>
                <span className={labelClass}>2. Comment évaluez-vous la gestion actuelle ?</span>
                <div className="mt-2 grid grid-cols-5 gap-1.5">{MANAGEMENT_RATINGS.map((r) => (
                  <button key={r.id} type="button" onClick={() => setRating(r.id)} className={`flex flex-col items-center rounded-lg border py-2 text-[10px] font-medium ${rating === r.id ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-slate-500'}`}><span className="text-xl">{r.emoji}</span>{r.label}</button>
                ))}</div>
              </div>
              <div>
                <span className={labelClass}>3. Que souhaitez-vous améliorer ?</span>
                <div className="mt-2 space-y-1.5">{WISHES.map((w) => (
                  <label key={w} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={wishes.includes(w)} onChange={() => setWishes((c) => (c.includes(w) ? c.filter((x) => x !== w) : [...c, w]))} />{w}</label>
                ))}</div>
              </div>
              <div>
                <label className={labelClass}>Laissez-nous une suggestion, un commentaire</label>
                <textarea rows={3} maxLength={1000} className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-brand-600 focus:outline-none" placeholder="Un bien particulier ? Un bouton ou un champ à ajouter ? Dites-nous tout." value={suggestion} onChange={(e) => setSuggestion(e.target.value)} />
              </div>
            </div>
          )}

          {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}

          <div>
            {step === 'account' && <Button size="lg" className="w-full" onClick={validateAccount}>Continuer <ArrowRight className="ml-1.5 h-4 w-4" /></Button>}
            {step === 'kind' && <Button size="lg" className="w-full" onClick={() => (draft.kind ? next('describe') : setError('Choisissez le type de bien.'))}>Suivant <ArrowRight className="ml-1.5 h-4 w-4" /></Button>}
            {step === 'describe' && <Button size="lg" className="w-full" onClick={() => { const e = describeErrors(draft); e ? setError(e) : next('location'); }}>Suivant <ArrowRight className="ml-1.5 h-4 w-4" /></Button>}
            {step === 'location' && <Button size="lg" className="w-full" onClick={() => { const e = locationErrors(draft); e ? setError(e) : next('final'); }}>Suivant <ArrowRight className="ml-1.5 h-4 w-4" /></Button>}
            {step === 'final' && <Button size="lg" className="w-full" isLoading={loading} onClick={submit}>Créer mon espace Piloth <ArrowRight className="ml-1.5 h-4 w-4" /></Button>}
          </div>
          <p className="text-center text-xs text-slate-500">Vous avez déjà un compte ? <Link to="/login" className="font-semibold text-brand-700 underline">Se connecter</Link></p>
        </div>

        {step !== 'account' && <aside className="lg:sticky lg:top-6 lg:self-start"><PropertyLivePreview draft={draft} owner={fullName.trim()} /></aside>}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-linear-to-b from-brand-50/60 to-slate-50 px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-col items-center gap-1"><Link to="/" aria-label="Daheemo"><Logo /></Link><span className="text-xs font-semibold text-brand-700">Piloth · votre espace propriétaire, simplement. Gratuit.</span></div>
        {children}
      </div>
    </div>
  );
}

function Field({ icon: Icon, label, error, children }: { icon: React.ComponentType<{ className?: string }>; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className={`${labelClass} flex items-center gap-1.5`}><Icon className="h-3.5 w-3.5 text-slate-400" />{label}</label>
      {children}
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
