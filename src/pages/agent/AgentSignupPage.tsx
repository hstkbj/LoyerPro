import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, FileText, BadgeCheck } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Logo } from '../../components/ui/Logo';
import { Button } from '../../components/ui/Button';
import { Honeypot } from '../../components/ui/Honeypot';
import { Seo } from '../../components/seo/Seo';
import { checkSpam, createSpamGuard, recordSubmission } from '../../lib/antiSpam';
import { compressImageToDataUrl } from '../../lib/imageCompress';
import { isValidBeninPhone } from '../../lib/phone';
import { PROPERTY_TYPES } from '../../lib/catalog';
import { agentService } from '../../services/agents/agentService';
import { fieldClass, labelClass } from '../dashboard/operations/shared';
import type { VerificationDocument } from '../../types';

/** Inscription d'un agent immobilier : téléphone + mot de passe. E-mail et pièce d'identité facultatifs. */
export function AgentSignupPage() {
  const navigate = useNavigate();
  const { signIn, submitVerificationDocuments } = useAuth();
  const guard = useMemo(() => createSpamGuard(), []);
  const [f, setF] = useState({ last_name: '', first_name: '', agency_name: '', phone: '', email: '', city: '', neighborhood: '', intervention_zone: '', password: '' });
  const [types, setTypes] = useState<string[]>([]);
  const [avatar, setAvatar] = useState('');
  const [idDoc, setIdDoc] = useState<{ name: string; url: string } | null>(null);
  const [honeypot, setHoneypot] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((p) => ({ ...p, [k]: e.target.value }));
  const typeOptions = Array.from(new Set(PROPERTY_TYPES.map((t) => t.type)));

  const pickAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    try { setAvatar(await compressImageToDataUrl(file, { maxSize: 240, quality: 0.7 })); setError(''); } catch { setError('Photo illisible, essayez une autre image.'); }
  };
  const pickId = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file) return;
    if (file.size > 10 * 1024 * 1024) { setError('Le fichier ne doit pas dépasser 10 Mo.'); return; }
    try { setIdDoc({ name: file.name, url: await compressImageToDataUrl(file, { maxSize: 1800, quality: 0.8 }) }); setError(''); } catch { setError('Pièce illisible, essayez une photo (JPG/PNG).'); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (f.last_name.trim().length < 2 || f.first_name.trim().length < 2) return setError('Nom et prénom requis.');
    if (!isValidBeninPhone(f.phone)) return setError('Numéro WhatsApp invalide (ex. 97 00 00 00).');
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) return setError('Adresse e-mail invalide.');
    if (!f.city.trim()) return setError('Indiquez votre ville / quartier.');
    if (f.password.length < 8) return setError('Mot de passe : 8 caractères minimum.');
    const spam = checkSpam({ guard, honeypotValue: honeypot, formKey: 'agent-signup', maxPerWindow: 3 });
    if (!spam.ok) { if (!spam.silent) setError(spam.message); return; }
    setLoading(true); setError('');
    try {
      const { login_email } = await agentService.register({ ...f, property_types: types, avatar_url: avatar || undefined, website: honeypot });
      recordSubmission('agent-signup');
      const r = await signIn(login_email, f.password);
      if (r.error) throw new Error(r.error);
      if (idDoc) {
        const doc: VerificationDocument = { id: 'doc_' + Math.random().toString(36).slice(2, 9), document_type: 'identity', type_id: 'identity', type_label: "Pièce d'identité", name: idDoc.name, file_url: idDoc.url, uploaded_at: new Date().toISOString(), status: 'pending' };
        await submitVerificationDocuments([doc]).catch(() => undefined);
      }
      navigate('/agent');
    } catch (err: any) {
      setError(err.message || 'Inscription impossible.');
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-[80vh] bg-slate-50 py-10 px-4">
      <Seo title="Devenir agent immobilier" path="/devenir-agent" />
      <div className="mx-auto max-w-xl">
        <div className="text-center mb-6">
          <Link to="/" className="inline-flex" aria-label="Daheemo"><Logo /></Link>
          <h1 className="mt-4 font-display text-2xl font-bold text-ink">Inscription Agent immobilier</h1>
          <p className="mt-1 text-sm text-slate-600">Publiez vos annonces, recevez des visites et suivez vos commissions.</p>
        </div>
        <form onSubmit={submit} noValidate className="relative space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-sm">
          <Honeypot value={honeypot} onChange={setHoneypot} />
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
          <div className="flex items-center gap-4">
            <label className="relative flex h-20 w-20 cursor-pointer items-center justify-center overflow-hidden rounded-full border-2 border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:border-brand-400">
              {avatar ? <img src={avatar} alt="Aperçu de la photo" className="h-full w-full object-cover" /> : <Camera className="h-6 w-6" />}
              <input type="file" accept="image/*" className="sr-only" onChange={pickAvatar} aria-label="Photo de profil" />
            </label>
            <p className="text-xs text-slate-500">Photo de profil (facultative mais recommandée : elle rassure les visiteurs).</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label htmlFor="a-ln" className={labelClass}>Nom *</label><input id="a-ln" className={fieldClass} value={f.last_name} onChange={set('last_name')} autoComplete="family-name" /></div>
            <div><label htmlFor="a-fn" className={labelClass}>Prénom *</label><input id="a-fn" className={fieldClass} value={f.first_name} onChange={set('first_name')} autoComplete="given-name" /></div>
          </div>
          <div><label htmlFor="a-ag" className={labelClass}>Nom de l'agence</label><input id="a-ag" className={fieldClass} value={f.agency_name} onChange={set('agency_name')} placeholder="Facultatif" /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label htmlFor="a-ph" className={labelClass}>Numéro WhatsApp *</label><input id="a-ph" inputMode="tel" className={fieldClass} value={f.phone} onChange={set('phone')} placeholder="+229 97 00 00 00" autoComplete="tel" /></div>
            <div><label htmlFor="a-em" className={labelClass}>E-mail <span className="font-normal normal-case text-slate-400">(facultatif)</span></label><input id="a-em" type="email" className={fieldClass} value={f.email} onChange={set('email')} autoComplete="email" /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label htmlFor="a-ci" className={labelClass}>Ville *</label><input id="a-ci" className={fieldClass} value={f.city} onChange={set('city')} placeholder="Cotonou" /></div>
            <div><label htmlFor="a-qu" className={labelClass}>Quartier</label><input id="a-qu" className={fieldClass} value={f.neighborhood} onChange={set('neighborhood')} placeholder="Fidjrossè" /></div>
          </div>
          <div><label htmlFor="a-zo" className={labelClass}>Zone d'intervention</label><input id="a-zo" className={fieldClass} value={f.intervention_zone} onChange={set('intervention_zone')} placeholder="Cotonou, Calavi, Porto-Novo…" /></div>
          <fieldset>
            <legend className={labelClass}>Type de biens</legend>
            <div className="flex flex-wrap gap-2">
              {typeOptions.map((t) => {
                const on = types.includes(t);
                return <button type="button" key={t} aria-pressed={on} onClick={() => setTypes((p) => on ? p.filter((x) => x !== t) : [...p, t])}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium ${on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}>{t}</button>;
              })}
            </div>
          </fieldset>
          <div>
            <span className={labelClass}>Pièce d'identité <span className="font-normal normal-case text-slate-400">(facultative)</span></span>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs text-slate-600 hover:border-brand-400">
              <FileText className="h-4 w-4" /> {idDoc ? idDoc.name : 'Ajouter une photo de votre pièce'}
              <input type="file" accept="image/*" className="sr-only" onChange={pickId} />
            </label>
            <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500"><BadgeCheck className="h-3.5 w-3.5 text-emerald-600" /> Avec une pièce validée, vous obtenez le badge « Agent vérifié ».</p>
          </div>
          <div><label htmlFor="a-pw" className={labelClass}>Mot de passe *</label><input id="a-pw" type="password" className={fieldClass} value={f.password} onChange={set('password')} autoComplete="new-password" placeholder="8 caractères minimum" /></div>
          <Button type="submit" variant="primary" isLoading={loading} className="w-full">Créer mon compte Agent</Button>
          <p className="text-center text-xs text-slate-500">Déjà inscrit ? <Link to="/login" className="font-semibold text-brand-600">Connexion</Link> avec votre numéro et votre mot de passe.</p>
        </form>
      </div>
    </div>
  );
}
