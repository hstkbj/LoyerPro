import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Phone, Wallet, FileText, Scale, Wrench, HeartHandshake } from 'lucide-react';
import { Seo } from '../../components/seo/Seo';
import { useGeo } from '../../contexts/GeoContext';
import { MANDAH_ENABLED } from '../../lib/features';

/** Taux de la formule Gestion (HT, sur les loyers encaissés) et référence « agence classique ». */
export const GESTION_RATE = 0.059;
export const CLASSIC_AGENCY_RATE = 0.1;

const SERVICES = [
  { icon: Phone, title: 'Location rapide', text: "Diffusion de l'annonce, visites et sélection des candidats." },
  { icon: Wallet, title: 'Recouvrement', text: 'Encaissement des loyers et relances des retards.' },
  { icon: FileText, title: 'Administratif', text: 'Contrats, quittances et suivi du dossier locataire.' },
  { icon: Scale, title: 'Protection juridique', text: 'Accompagnement en cas de litige avec un locataire.' },
  { icon: Wrench, title: 'Entretien', text: "Suivi des interventions et des réparations." },
  { icon: HeartHandshake, title: 'Accompagnement', text: 'Un interlocuteur pour vos questions de bailleur.' },
];

const PILOT_FEATURES = [
  { title: 'Vos biens et vos locataires :', text: 'contrats, paiements, historiques, échéances, états des lieux, photos, toutes vos infos centralisées, accessibles en 1 clic' },
  { title: 'Loyers :', text: 'encaissements suivis, relances automatiques, plus aucun oubli' },
  { title: 'Baux, quittances, factures… :', text: 'générés et signés automatiquement' },
  { title: 'Devis, travaux, suivi…', text: '' },
  { title: 'Finance et comptabilité :', text: '100% automatisées, vos chiffres toujours à jour, sans tableur.' },
  { title: 'Messagerie, notifications et alertes intelligentes :', text: "communiquez avec vos locataires, rappel de fin de bail, de loyer impayé, d'entretien à prévoir." },
  { title: 'Location de vos biens :', text: 'rechercher les locataires fiables pour vos biens tout en réduisant les vacances locatives.' },
];

export function ServicesPage() {
  const { formatPrice } = useGeo();
  const [rent, setRent] = useState('');
  const [units, setUnits] = useState('1');
  const monthly = (Number(rent) || 0) * Math.max(1, Math.min(500, Number(units) || 1));
  const yearly = monthly * 12;
  const ours = yearly * GESTION_RATE;
  const classic = yearly * CLASSIC_AGENCY_RATE;

  return (
    <>
      <Seo title={MANDAH_ENABLED ? "Offres Daheemo Piloth et Mandah" : "Offres Daheemo Piloth"} description={MANDAH_ENABLED ? "Avec Daheemo Piloth, gérez vous-même vos locations. Avec Daheemo Mandah, confiez leur gestion à notre équipe." : "Avec Daheemo Piloth, gérez vous-même vos locations gratuitement : locataires, loyers, quittances et rappels."} path="/services" />
      <main>
        <section className="overflow-hidden bg-sand-50 px-4 py-12 sm:py-16">
          <div className="mx-auto grid max-w-6xl items-center gap-8 md:grid-cols-2 md:gap-10">
            <div>
              <p className="font-script text-2xl text-brand-600">La gestion locative réinventée.</p>
              <h1 className="mt-2 text-4xl font-bold text-ink sm:text-5xl">{MANDAH_ENABLED ? 'Gérez vous-même, ou déléguez-nous' : 'Gérez vos locations vous-même'}</h1>
              <p className="mt-5 text-lg leading-relaxed text-slate-700">Daheemo a pour objectif de simplifier la location : aider les propriétaires à gérer leurs biens et permettre aux locataires de trouver des logements auprès de bailleurs vérifiés.</p>
              {MANDAH_ENABLED && <p className="mt-3 text-slate-600">Choisissez l’autonomie avec Daheemo Piloth ou déléguez la gestion locative à notre équipe avec Daheemo Mandah.</p>}
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/piloth" className="rounded-md bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-700">Essayer Piloth</Link>
                {MANDAH_ENABLED && <Link to="/confier-mon-bien" className="rounded-md border border-brand-600 bg-white px-5 py-3 text-sm font-semibold text-brand-800 transition hover:bg-brand-50">Confier mon bien</Link>}
              </div>
            </div>
            <img src="/pilote-owner-plans.jpg" alt="Un homme consulte les plans d’un logement à côté d’un ordinateur." className="mx-auto aspect-[3/2] w-full max-w-xl rounded-2xl object-cover shadow-lg ring-1 ring-black/5" />
          </div>
        </section>

        <section className={`mx-auto grid gap-6 px-4 py-14 sm:px-6 ${MANDAH_ENABLED ? 'max-w-5xl md:grid-cols-2' : 'max-w-xl'}`} aria-label="Offres">
          <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-7">
            <h2 className="text-2xl font-bold text-ink">Daheemo Piloth</h2>
            <p className="mt-1 text-sm text-slate-500">L’espace gratuit pour centraliser l’administration de vos biens, suivre vos locations et garder la maîtrise de votre patrimoine.</p>
            <p className="mt-5 text-3xl font-bold text-ink">Gratuit</p>
            <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-700">
              {PILOT_FEATURES.map(({ title }) => (
                <li key={title} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />{title}</li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-slate-500">Une commission, dont le taux figure au contrat, s'applique à chaque nouveau locataire.</p>
            <Link to="/piloth" className="mt-6 rounded-md border border-brand-600 px-5 py-3 text-center text-sm font-semibold text-brand-800 hover:bg-brand-50">Commencer Piloth</Link>
          </article>

          {MANDAH_ENABLED && <article className="flex flex-col rounded-xl border-2 border-brand-600 bg-white p-7 shadow-sm">
            <h2 className="text-2xl font-bold text-ink">Daheemo Mandah</h2>
            <p className="mt-1 text-sm text-slate-500">Confiez votre bien à notre équipe : nous vous accompagnons dans la location et le suivi quotidien pour réduire les démarches et gagner en sérénité.</p>
            <p className="mt-5 text-3xl font-bold text-brand-700">5,9 % <span className="text-base font-medium text-slate-500">HT des loyers encaissés</span></p>
            <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-700">
              {['Tout Daheemo Piloth', ...SERVICES.map((s) => s.title)].map((t) => (
                <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />{t}</li>
              ))}
            </ul>
            <Link to="/confier-mon-bien" className="mt-6 rounded-md bg-brand-600 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-brand-700">Confier mon bien</Link>
          </article>}
        </section>

        <section className="bg-white px-4 py-16 sm:px-6" aria-labelledby="titre-pilote">
          <div className="mx-auto max-w-6xl">
            <div className="grid items-center gap-8 lg:grid-cols-[1.05fr_.95fr]">
              <div className="max-w-4xl">
                <p className="font-script text-2xl text-brand-600">Daheemo Piloth</p>
                <h2 id="titre-pilote" className="mt-2 text-2xl font-bold text-ink sm:text-3xl">100% pensé pour vous faire gagner du temps et rendre la gestion de vos biens immobiliers plus simple, efficace et sereine.</h2>
                <p className="mt-5 leading-relaxed text-slate-600">Vous êtes propriétaire bailleur ? Avec Daheemo Piloth, gérez vous-même vos biens, seul ou avec l'aide d'un proche ou d'un professionnel, et gardez le contrôle de votre patrimoine, même à distance :</p>
                <p className="mt-4 rounded-lg bg-sand-50 p-4 text-sm font-semibold text-brand-800">Toute la gestion administrative automatisée et accessible. Simple, efficace et gratuit. Sans aucune limite.</p>
              </div>
              <img src="/pilote-property-keys.jpg" alt="Maquette d’une maison et clés posées sur un plan immobilier." loading="lazy" className="mx-auto aspect-[3/2] w-full max-w-xl rounded-2xl object-cover shadow-md ring-1 ring-black/5" />
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {PILOT_FEATURES.map(({ title, text }) => (
                <article key={title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-50 text-brand-700" aria-hidden="true">
                    <Check className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-ink">{title}</h3>
                  {text && <p className="mt-2 text-sm leading-relaxed text-slate-600">{text}</p>}
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-sand-50 px-4 py-14 sm:px-6" aria-labelledby="titre-accessibilite">
          <div className="mx-auto grid max-w-6xl items-center gap-8 md:grid-cols-2 md:gap-12">
            <div>
              <p className="font-script text-xl text-brand-600">Daheemo Piloth</p>
              <h2 id="titre-accessibilite" className="mt-2 text-2xl font-bold text-ink sm:text-3xl">Votre portefeuille immobilier accessible partout ! Tout le temps !</h2>
              <div className="mt-6 space-y-5">
                <div>
                  <h3 className="font-semibold text-ink">Sur tous vos appareils</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">Pilotez vos biens depuis votre ordinateur, votre tablette et même votre smartphone.</p>
                </div>
                <div>
                  <h3 className="font-semibold text-ink">24H / 7 jrs</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">Accédez à votre tableau de bord à tout moment. De jour comme de nuit.</p>
                </div>
                <div>
                  <h3 className="font-semibold text-ink">Vue 360°.</h3>
                </div>
                <div>
                  <h3 className="font-semibold text-ink">Où que vous soyez</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">Daheemo Piloth est disponible où que vous soyez. Gérez vos locations depuis n'importe où et gardez une vue claire sur votre patrimoine immobilier.</p>
                </div>
              </div>
            </div>
            <img src="/pilote-multidevice.svg" alt="Illustration de Daheemo Piloth sur ordinateur et smartphone." className="mx-auto w-full max-w-xl" />
          </div>
        </section>

        <section className="px-4 py-16 sm:px-6" aria-labelledby="titre-gratuite">
          <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[.8fr_1.2fr]">
            <div className="rounded-2xl bg-brand-700 p-7 text-white sm:p-9">
              <p className="text-sm font-semibold uppercase tracking-wider text-pink-100">Daheemo Piloth</p>
              <h2 id="titre-gratuite" className="mt-3 text-3xl font-bold">Gratuit, pour toujours.</h2>
              <p className="mt-3 text-lg text-white/90">Sans engagement. Et c’est vous qui pilotez votre patrimoine.</p>
              <Link to="/piloth" className="mt-7 inline-flex rounded-md bg-white px-5 py-3 text-sm font-semibold text-brand-800 shadow-sm transition hover:bg-brand-50">Commencer Piloth</Link>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
              <h2 className="text-2xl font-bold text-ink">Ce qu’on nous demande souvent :</h2>
              <p className="mt-3 text-lg font-semibold text-brand-700">Piloth gratuit ? Vraiment ?</p>
              <p className="mt-2 text-slate-700">Oui, oui. Vraiment ! Daheemo Piloth est gratuit et le restera. Notre modèle économique repose sur des bases simples et transparentes : nous nous rémunérons grâce aux commissions de location et auprès d’artisans qui interviennent pour des travaux de rénovation, réparation ou maintenance de vos biens immobiliers lorsque vous en exprimez le besoin.</p>
              <p className="mt-3 text-slate-700">Notre ambition est de pouvoir vous offrir des prestations de qualité réalisées par des professionnels sélectionnés et dont les tarifs sont préalablement négociés pour vous faire bénéficier de services compétitifs.</p>
              <p className="mt-5 border-t border-slate-100 pt-4 text-sm leading-relaxed text-slate-600">Vos données ainsi que celles de vos locataires sont strictement confidentielles. Nous n’en faisons aucun usage commercial. Vous n’êtes ni un produit ni une monnaie d’échange, mais une communauté d’utilisateurs à laquelle nous tenons.</p>
            </div>
          </div>
        </section>

        {MANDAH_ENABLED && <section className="bg-sand-50 px-4 py-14 sm:px-6" aria-labelledby="titre-simu">
          <div className="mx-auto max-w-3xl">
            <h2 id="titre-simu" className="text-2xl font-bold text-ink sm:text-3xl">Simulez vos frais de gestion</h2>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="sim-rent" className="mb-1 block text-xs font-semibold text-slate-700">Loyer mensuel moyen par bien</label>
                <input id="sim-rent" type="number" min="0" inputMode="numeric" value={rent} onChange={(e) => setRent(e.target.value)} placeholder="ex. 120000" className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20" />
              </div>
              <div>
                <label htmlFor="sim-units" className="mb-1 block text-xs font-semibold text-slate-700">Nombre de biens</label>
                <input id="sim-units" type="number" min="1" max="500" value={units} onChange={(e) => setUnits(e.target.value)} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20" />
              </div>
            </div>
            <div className="mt-6 grid gap-4 sm:grid-cols-2" aria-live="polite">
              <div className="rounded-xl border-2 border-brand-600 bg-white p-5">
                <p className="text-sm font-semibold text-brand-700">Daheemo Mandah (5,9 % HT)</p>
                <p className="mt-1 text-2xl font-bold text-ink">{formatPrice(Math.round(ours))}<span className="text-sm font-normal text-slate-500"> / an</span></p>
                <p className="text-xs text-slate-500">{formatPrice(Math.round(ours / 12))} par mois</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-sm font-semibold text-slate-600">Agence classique (10 %)</p>
                <p className="mt-1 text-2xl font-bold text-ink">{formatPrice(Math.round(classic))}<span className="text-sm font-normal text-slate-500"> / an</span></p>
                <p className="text-xs text-slate-500">{formatPrice(Math.round(classic / 12))} par mois</p>
              </div>
            </div>
            {monthly > 0 && (
              <p className="mt-4 rounded-lg bg-brand-50 p-3 text-sm font-medium text-brand-800">
                Écart : {formatPrice(Math.round(classic - ours))} par an en moins qu'avec une agence à 10 %.
              </p>
            )}
            <p className="mt-3 text-xs text-slate-500">Estimation indicative : les 10 % d'une agence classique sont un taux de référence, les honoraires réels varient selon les agences. Le taux Daheemo s'applique aux loyers effectivement encaissés.</p>
          </div>
        </section>}

        {MANDAH_ENABLED ? <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6" aria-labelledby="titre-serv">
          <h2 id="titre-serv" className="text-2xl font-bold text-ink sm:text-3xl">Ce que couvre Daheemo Mandah</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-xl border border-slate-200 bg-white p-5">
                <Icon className="h-6 w-6 text-brand-600" aria-hidden="true" />
                <h3 className="mt-3 text-base font-semibold text-ink">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </div>
            ))}
          </div>
          <p className="mt-10 text-center font-script text-2xl text-brand-600">Think People. Make different.</p>
        </section> : <p className="px-4 pb-14 text-center font-script text-2xl text-brand-600">Think People. Make different.</p>}
      </main>
    </>
  );
}
