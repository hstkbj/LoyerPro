import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useAuth } from '../../../contexts/AuthContext';
import { useGeo } from '../../../contexts/GeoContext';
import { Button } from '../../../components/ui/Button';
import { DescribeStep, KindStep, LocationStep } from '../../../components/piloth/PropertySteps';
import { PropertyLivePreview } from '../../../components/piloth/PropertyLivePreview';
import { describeErrors, emptyDraft, locationErrors, type PropertyDraft } from '../../../lib/pilothCatalog';
import { pilothOnboarding } from '../../../services/piloth/pilothService';

type Step = 'kind' | 'describe' | 'location';
const STEPS: { id: Step; title: string; sub: string }[] = [
  { id: 'kind', title: 'Présentons votre bien.', sub: 'Quel type de bien souhaitez-vous enregistrer ?' },
  { id: 'describe', title: 'Décrivons votre bien.', sub: 'Quelques détails pour mieux le gérer.' },
  { id: 'location', title: 'Où se trouve votre bien ?', sub: 'Aidez-nous à localiser facilement votre propriété.' },
];

/** « Ajouter un nouveau bien » : même formulaire que l'inscription Piloth, sans les informations personnelles. */
export function PilothPropertyCreatePage() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { currentCountry, availableCountries } = useGeo();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<PropertyDraft>(() => emptyDraft(profile?.country || currentCountry.name, profile?.city || currentCountry.cities[0] || ''));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const country = availableCountries.find((c) => c.name === draft.country) || currentCountry;
  const cur = STEPS[step];

  const go = async () => {
    setError('');
    if (step === 0) return draft.kind ? setStep(1) : setError('Choisissez le type de bien.');
    if (step === 1) { const e = describeErrors(draft); return e ? setError(e) : setStep(2); }
    const e = locationErrors(draft);
    if (e) return setError(e);
    if (!profile?.id) return setError('Session expirée : reconnectez-vous.');
    setSaving(true);
    try {
      await pilothOnboarding.createFromDraft(draft, profile.id);
      navigate('/dashboard/invitations');
    } catch (err: any) {
      setError(err?.message || "Le bien n'a pas pu être enregistré.");
    } finally { setSaving(false); }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
          <div className="flex items-center gap-3">
            <button onClick={() => (step === 0 ? navigate('/dashboard/properties') : setStep(step - 1))} aria-label="Retour" className="rounded p-1 text-slate-400 hover:text-slate-900"><ArrowLeft className="h-5 w-5" /></button>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${((step + 1) / 3) * 100}%` }} /></div>
            <span className="text-xs font-semibold text-slate-500">{step + 1}/3</span>
          </div>
          <div><h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{cur.title}</h1><p className="mt-1 text-sm text-slate-500">{cur.sub}</p></div>
          {step === 0 && <KindStep draft={draft} setDraft={setDraft} />}
          {step === 1 && <DescribeStep draft={draft} setDraft={setDraft} />}
          {step === 2 && <LocationStep draft={draft} setDraft={setDraft} countries={availableCountries.map((c) => c.name)} cities={country.cities} />}
          {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
          <Button size="lg" className="w-full" onClick={go} isLoading={saving}>
            {step < 2 ? <>Suivant <ArrowRight className="ml-1.5 h-4 w-4" /></> : <><Check className="mr-1.5 h-4 w-4" />Enregistrer mon bien</>}
          </Button>
        </div>
        <aside className="lg:sticky lg:top-4 lg:self-start"><PropertyLivePreview draft={draft} /></aside>
      </div>
    </div>
  );
}
