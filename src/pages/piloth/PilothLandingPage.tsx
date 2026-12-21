import React from 'react';
import { MANDAH_ENABLED } from '../../lib/features';
import { Link } from 'react-router-dom';
import { ArrowRight, Bell, CheckCircle2, FileText, LineChart, Link2, Smartphone, Wallet } from 'lucide-react';
import { Seo } from '../../components/seo/Seo';

const FEATURES = [
  { icon: Link2, title: 'Un lien par catégorie de logements', text: 'Envoyez-le par WhatsApp : leur compte locataire est créé automatiquement.' },
  { icon: Bell, title: 'Rappels automatiques', text: 'Votre locataire est prévenu avant et après la date d’encaissement, avec son lien de paiement.' },
  { icon: FileText, title: 'Quittances automatiques', text: 'Chaque loyer encaissé génère sa quittance, prête à être envoyée.' },
  { icon: Wallet, title: 'Suivi des finances', text: 'Encaissements, charges et dépenses : vous savez toujours où vous en êtes.' },
  { icon: LineChart, title: 'Vue à 360° sur vos revenus', text: 'Loyers attendus, reçus et en retard, bien par bien.' },
  { icon: Smartphone, title: 'Partout, depuis votre téléphone', text: 'Gérez vos locations à distance, même depuis l’étranger.' },
];

const STEPS = [
  ['Parlons de vous', 'Votre nom, votre numéro WhatsApp. L’e-mail est facultatif.'],
  ['Présentons votre bien', 'Appartement, maison, boutique… Le formulaire s’adapte à votre bien.'],
  ['Invitez vos locataires', 'Un lien unique par catégorie de logements. C’est tout.'],
];

/** Page d'accueil de Daheemo Piloth : première page vue avant l'inscription du propriétaire. */
export function PilothLandingPage() {
  return (
    <div className="bg-white">
      <Seo title="Daheemo Piloth : gérez vos locations gratuitement" description="Piloth est l'espace gratuit des propriétaires : locataires invités par lien, rappels et quittances automatiques, suivi des loyers." path="/piloth" />

      <section className="bg-linear-to-b from-brand-50 to-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:py-20">
          <div>
            <p className="font-script text-2xl text-brand-600">Daheemo Piloth</p>
            <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">Gérez vos locations simplement. Gratuitement.</h1>
            <p className="mt-4 max-w-xl text-lg text-slate-600">Suivez vos biens, vos locataires et vos loyers depuis un seul espace. Rappels et quittances sont automatiques.</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link to="/register" className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand-600 px-6 text-base font-semibold text-white shadow-sm hover:bg-brand-700">
                Créer un compte gratuitement <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Link>
              <Link to="/login" className="text-sm font-semibold text-slate-700 underline underline-offset-4 hover:text-brand-700">J’ai déjà un compte</Link>
            </div>
            <ul className="mt-6 space-y-1.5 text-sm text-slate-600">
              {['Sans carte bancaire', 'Prêt en quelques minutes', 'Aucun document exigé à l’inscription'].map((t) => (
                <li key={t} className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-brand-600" aria-hidden="true" />{t}</li>
              ))}
            </ul>
          </div>
          <img src="/pilote-multidevice.svg" alt="Daheemo Piloth sur ordinateur et téléphone" className="mx-auto w-full max-w-lg" />
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <h2 className="text-center text-3xl font-bold text-slate-900">Tout ce qu’il faut pour gérer vos biens</h2>
        <div className="mt-9 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <article key={f.title} className="rounded-xl border border-slate-200 p-5">
              <f.icon className="h-6 w-6 text-brand-600" aria-hidden="true" />
              <h3 className="mt-3 font-semibold text-slate-900">{f.title}</h3>
              <p className="mt-1 text-sm text-slate-600">{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="bg-slate-50 py-14">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-bold text-slate-900">Démarrez en 3 étapes</h2>
          <ol className="mt-8 grid gap-5 sm:grid-cols-3">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="rounded-xl bg-white p-5 shadow-xs">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                <p className="mt-3 font-semibold text-slate-900">{t}</p>
                <p className="mt-1 text-sm text-slate-600">{d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-9 text-center">
            <Link to="/register" className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-brand-600 px-6 text-base font-semibold text-white hover:bg-brand-700">
              Créer un compte gratuitement <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
            <p className="mt-3 text-xs text-slate-500">Piloth est gratuit.{MANDAH_ENABLED && <> Vous préférez déléguer ? Découvrez <Link to="/services" className="font-semibold text-brand-700 underline">Daheemo Mandah</Link>.</>}</p>
          </div>
        </div>
      </section>
    </div>
  );
}
