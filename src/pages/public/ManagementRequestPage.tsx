import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Send } from 'lucide-react';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Honeypot } from '../../components/ui/Honeypot';
import { Seo } from '../../components/seo/Seo';
import { SITE } from '../../lib/site';
import { HONEYPOT_FIELD, checkSpam, createSpamGuard, recordSubmission } from '../../lib/antiSpam';
import { PROPERTY_TYPES, USAGE_CATEGORIES, cleanReferralCode } from '../../lib/catalog';
import { getSupabase } from '../../services/supabase/client';
import * as v from '../../lib/validation';

const OCCUPANCY = [
  { id: 'vacant', label: 'Libre' },
  { id: 'soon_vacant', label: 'Bientôt libre' },
  { id: 'occupied', label: 'Occupé' },
];
const MOTIVATIONS = [
  { id: 'find_tenant', label: 'Trouver un locataire rapidement' },
  { id: 'collect_rent', label: 'Encaisser les loyers sans relances' },
  { id: 'admin', label: 'Me libérer des démarches administratives' },
  { id: 'legal', label: 'Être protégé juridiquement' },
  { id: 'maintenance', label: "Faire entretenir mon bien" },
  { id: 'support', label: 'Être accompagné au quotidien' },
];

type Field = 'fullName' | 'email' | 'phone' | 'propertyTypes';

function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

export function ManagementRequestPage() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', city: '', message: '' });
  const [propertyTypes, setPropertyTypes] = useState<string[]>([]);
  const [usages, setUsages] = useState<string[]>([]);
  const [occupancy, setOccupancy] = useState('');
  const [motivations, setMotivations] = useState<string[]>([]);
  const [referral, setReferral] = useState(() => cleanReferralCode(params.get('ref') || ''));
  const [honeypot, setHoneypot] = useState('');
  const [errors, setErrors] = useState<v.Errors<Field>>({});
  const [serverError, setServerError] = useState('');
  const [sending, setSending] = useState(false);
  const [ticket, setTicket] = useState<string | null>(null);
  const guard = useMemo(() => createSpamGuard(), []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [ticket]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError('');
    const found = v.compact<Field>({
      fullName: v.fullName(form.fullName),
      email: v.email(form.email),
      phone: v.phone(form.phone),
      propertyTypes: propertyTypes.length === 0 ? 'Choisissez au moins un type de bien.' : '',
    });
    setErrors(found);
    if (!v.isValid(found)) return;

    const spam = checkSpam({ guard, honeypotValue: honeypot, formKey: 'management' });
    if (!spam.ok) {
      if (spam.silent) setTicket('LP-' + Math.floor(100000 + Math.random() * 900000));
      else setServerError(spam.message);
      return;
    }

    setSending(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const { data } = (await getSupabase()?.auth.getSession()) ?? { data: null };
      if (data?.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
      const res = await fetch('/api/management-requests', {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...form, propertyTypes, usages, occupancy, motivations, referralCode: referral, [HONEYPOT_FIELD]: honeypot }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.ok) {
        recordSubmission('management');
        setTicket(body.ticket);
      } else if (res.status === 400 && body?.fields) {
        setErrors(body.fields);
        setServerError('Certains champs sont à corriger.');
      } else {
        setServerError(body?.error || `Envoi impossible. Écrivez-nous à ${SITE.supportEmail}.`);
      }
    } catch {
      setServerError(`Connexion impossible. Vérifiez votre réseau ou écrivez-nous à ${SITE.supportEmail}.`);
    } finally {
      setSending(false);
    }
  };

  if (ticket) {
    return (
      <>
        <Seo title="Demande envoyée" path="/confier-mon-bien" noindex />
        <main className="mx-auto max-w-xl px-4 py-20 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-brand-600" aria-hidden="true" />
          <h1 className="mt-4 text-3xl font-bold text-ink">Demande bien reçue</h1>
          <p className="mt-3 text-slate-600">
            Merci {form.fullName.split(' ')[0]}. L'équipe Daheemo étudie votre demande et vous contacte au {form.phone}.
          </p>
          <p className="mt-2 text-sm text-slate-500">Référence : <strong>{ticket}</strong></p>
          <p className="font-script mt-6 text-2xl text-brand-600">Votre bien, au bon endroit</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/" className="rounded-md bg-brand-600 px-5 py-3 text-sm font-semibold text-white hover:bg-brand-700">Retour à l'accueil</Link>
            <Link to="/services" className="rounded-md border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">Revoir les offres</Link>
          </div>
        </main>
      </>
    );
  }

  const chip = (on: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400'}`;

  return (
    <>
      <Seo title="Confier mon bien" description="Confiez la gestion de votre bien à Daheemo : trouver un locataire, encaisser les loyers, entretien et protection juridique." path="/confier-mon-bien" />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <p className="font-script text-2xl text-brand-600">Confiez votre bien</p>
        <h1 className="text-3xl font-bold text-ink sm:text-4xl">Dites-nous ce que vous possédez</h1>
        <p className="mt-3 text-slate-600">Quelques informations suffisent : nous vous rappelons pour parler de votre bien et de l'offre Gestion.</p>

        <form onSubmit={submit} noValidate className="mt-8 space-y-6" aria-label="Confier mon bien">
          <Honeypot value={honeypot} onChange={setHoneypot} />
          {serverError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              {serverError}
            </div>
          )}

          <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
            <legend className="px-1 text-sm font-semibold text-ink">Vos coordonnées</legend>
            <Input label="Nom complet" required autoComplete="name" error={errors.fullName} value={form.fullName} onChange={set('fullName')} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Input label="Téléphone (WhatsApp)" required type="tel" autoComplete="tel" inputMode="tel" error={errors.phone} value={form.phone} onChange={set('phone')} />
              <Input label="E-mail" required type="email" autoComplete="email" error={errors.email} value={form.email} onChange={set('email')} />
            </div>
            <Input label="Ville du bien" value={form.city} onChange={set('city')} />
          </fieldset>

          <fieldset className="space-y-3 rounded-lg border border-slate-200 bg-white p-5">
            <legend className="px-1 text-sm font-semibold text-ink">Votre bien</legend>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Types de bien">
              {PROPERTY_TYPES.map((t) => (
                <button key={t.type} type="button" aria-pressed={propertyTypes.includes(t.type)} onClick={() => setPropertyTypes(toggle(propertyTypes, t.type))} className={chip(propertyTypes.includes(t.type))}>{t.type}</button>
              ))}
            </div>
            {errors.propertyTypes && <p role="alert" className="text-xs text-rose-600">{errors.propertyTypes}</p>}
            <p className="pt-2 text-xs font-semibold text-slate-700">Usage</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Usage">
              {USAGE_CATEGORIES.map((u) => (
                <button key={u.id} type="button" aria-pressed={usages.includes(u.id)} onClick={() => setUsages(toggle(usages, u.id))} className={chip(usages.includes(u.id))}>{u.label}</button>
              ))}
            </div>
            <p className="pt-2 text-xs font-semibold text-slate-700">Occupation actuelle</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Occupation">
              {OCCUPANCY.map((o) => (
                <button key={o.id} type="button" role="radio" aria-checked={occupancy === o.id} onClick={() => setOccupancy(o.id)} className={chip(occupancy === o.id)}>{o.label}</button>
              ))}
            </div>
          </fieldset>

          <fieldset className="space-y-2 rounded-lg border border-slate-200 bg-white p-5">
            <legend className="px-1 text-sm font-semibold text-ink">Ce que vous attendez de nous</legend>
            {MOTIVATIONS.map((m) => (
              <label key={m.id} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={motivations.includes(m.id)} onChange={() => setMotivations(toggle(motivations, m.id))} className="rounded text-brand-600" />
                {m.label}
              </label>
            ))}
            <div className="pt-2">
              <label htmlFor="mr-msg" className="mb-1 block text-xs font-semibold text-slate-700">Précisions (facultatif)</label>
              <textarea id="mr-msg" rows={3} maxLength={2000} value={form.message} onChange={set('message')} className="w-full rounded-lg border border-slate-300 p-2.5 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20" />
            </div>
            <Input label="Code de parrainage (facultatif)" maxLength={20} autoComplete="off" value={referral} onChange={(e) => setReferral(cleanReferralCode(e.target.value))} />
          </fieldset>

          <Button type="submit" size="lg" isLoading={sending} className="w-full">
            <Send className="mr-2 h-4 w-4" aria-hidden="true" /> Envoyer ma demande
          </Button>
          <p className="text-center text-xs text-slate-500">
            Vos informations servent uniquement à vous recontacter. <Link to="/politique-de-confidentialite" className="underline">Politique de confidentialité</Link>.
          </p>
        </form>
      </main>
    </>
  );
}
