import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { ArrowRight } from 'lucide-react';
import { Logo } from '../../components/ui/Logo';
import { Honeypot } from '../../components/ui/Honeypot';
import { Seo } from '../../components/seo/Seo';
import { checkSpam, createSpamGuard } from '../../lib/antiSpam';
import * as v from '../../lib/validation';
import { agentLoginEmail, ownerLoginEmail, tenantLoginEmail, canonicalPhone } from '../../lib/phone';

export function LoginPage() {
  const navigate = useNavigate();
  const { signIn, verifyMfa, signOut } = useAuth();
  const [mfaStep, setMfaStep] = useState(false);
  const [mfaCode, setMfaCode] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const guard = useMemo(() => createSpamGuard(), []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = v.compact({
      email: email.includes('@') ? v.email(email) : (/^\d{6,12}$/.test(canonicalPhone(email)) ? undefined : 'Saisissez votre e-mail ou votre numéro de téléphone.'),
      password: v.required(password, 'Le mot de passe'),
    });
    setFieldErrors(errs);
    if (!v.isValid(errs)) {
      setError('');
      return;
    }
    const spam = checkSpam({ guard, honeypotValue: honeypot, formKey: 'login', maxPerWindow: 10 });
    if (!spam.ok) {
      if (!spam.silent) setError(spam.message);
      return;
    }

    setLoading(true);
    setError('');

    let res = await signIn(email.includes('@') ? email.trim() : ownerLoginEmail(email), password);
    // Un numéro peut aussi être celui d'un agent immobilier.
    if (res.error && !email.includes('@')) {
      for (const alt of [agentLoginEmail(email), tenantLoginEmail(email)]) {
        const r2 = await signIn(alt, password);
        if (!r2.error) { res = {}; break; }
      }
    }
    setLoading(false);

    if (res.error) {
      setError(res.error);
    } else if (res.mfaRequired) {
      setMfaStep(true);
    } else {
      navigate('/dashboard');
    }
  };

  const handleMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const r = await verifyMfa(mfaCode);
    setLoading(false);
    if (r.error) setError(r.error);
    else navigate('/dashboard');
  };

  return (
    <div className="min-h-[80vh] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <Seo title="Connexion" path="/login" noindex />
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="mb-4 inline-flex" aria-label="Daheemo, retour à l'accueil">
          <Logo />
        </Link>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
          Connexion à votre espace
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Gérez vos biens, loyers, locataires et contrats
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 sm:px-10 rounded-lg border border-slate-200 shadow-sm">
          {error && (
            <div role="alert" className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          {mfaStep && (
            <form onSubmit={handleMfa} className="space-y-4">
              <p className="text-sm text-slate-600">Entrez le code à 6 chiffres affiché dans votre application d'authentification.</p>
              <Input label="Code de sécurité" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} />
              <Button type="submit" variant="primary" size="lg" className="w-full" isLoading={loading}>Valider</Button>
              <button type="button" onClick={async () => { await signOut(); setMfaStep(false); setMfaCode(''); setError(''); }} className="w-full text-center text-xs text-slate-500 hover:text-slate-900">Annuler</button>
            </form>
          )}

          <form onSubmit={handleSubmit} noValidate className={`relative space-y-4 ${mfaStep ? 'hidden' : ''}`}>
            <Honeypot value={honeypot} onChange={setHoneypot} />
            <Input
              label="E-mail ou téléphone (agents)"
              type="text"
              required
              autoComplete="username"
              error={fieldErrors.email}
              placeholder="bailleur@exemple.bj ou 97 00 00 00"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <div className="space-y-1">
              <Input
                label="Mot de passe"
                type="password"
                required
                autoComplete="current-password"
                error={fieldErrors.password}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <div className="text-right">
                <Link
                  to="/auth/reset-password"
                  className="text-xs text-slate-500 hover:text-slate-900"
                >
                  Mot de passe oublié ?
                </Link>
              </div>
            </div>

            <Button type="submit" variant="primary" size="lg" className="w-full" isLoading={loading}>
              <span>Se connecter</span>
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center text-xs text-slate-500">
            Pas encore de compte ?{' '}
            <Link to="/auth/register" className="font-semibold text-slate-900 hover:underline">
              Créer mon compte
            </Link>
            <div className="mt-2">
              Agent immobilier ?{' '}
              <Link to="/devenir-agent" className="font-semibold text-slate-900 hover:underline">Créer mon compte agent</Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
