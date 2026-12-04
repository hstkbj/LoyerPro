import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Phone, Wallet, FileText, Scale, Wrench, HeartHandshake } from 'lucide-react';
import { Seo } from '../../components/seo/Seo';
import { useGeo } from '../../contexts/GeoContext';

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
      <Seo title="Offres Pilote et Gestion" description="Daheemo Pilote, le logiciel gratuit, ou Daheemo Gestion, la gestion déléguée à 5,9 % HT des loyers encaissés." path="/services" />
      <main>
        <section className="bg-sand-50 px-4 py-14 text-center sm:py-20">
          <p className="font-script text-2xl text-brand-600">La gestion locative réinventée</p>
          <h1 className="mx-auto mt-2 max-w-3xl text-4xl font-bold text-ink sm:text-5xl">Gérez vous-même, ou déléguez-nous</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600">Deux façons d'utiliser Daheemo, selon le temps que vous voulez consacrer à vos biens.</p>
        </section>

        <section className="mx-auto grid max-w-5xl gap-6 px-4 py-14 sm:px-6 md:grid-cols-2" aria-label="Offres">
          <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-7">
            <h2 className="text-2xl font-bold text-ink">Daheemo Pilote</h2>
            <p className="mt-1 text-sm text-slate-500">Vous gérez, nous vous équipons.</p>
            <p className="mt-5 text-3xl font-bold text-ink">Gratuit</p>
            <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-700">
              {['Logiciel de gestion : biens, locataires, contrats', 'Suivi des loyers et quittances', 'États des lieux, interventions et compteurs', 'Publication de vos annonces', 'Rappels de loyer par WhatsApp, SMS et e-mail'].map((t) => (
                <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />{t}</li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-slate-500">Une commission, dont le taux figure au contrat, s'applique à chaque nouveau locataire.</p>
            <Link to="/register" className="mt-6 rounded-md border border-brand-600 px-5 py-3 text-center text-sm font-semibold text-brand-800 hover:bg-brand-50">Commencer gratuitement</Link>
          </article>

          <article className="flex flex-col rounded-xl border-2 border-brand-600 bg-white p-7 shadow-sm">
            <h2 className="text-2xl font-bold text-ink">Daheemo Gestion</h2>
            <p className="mt-1 text-sm text-slate-500">Vous déléguez, nous nous en occupons.</p>
            <p className="mt-5 text-3xl font-bold text-brand-700">5,9 % <span className="text-base font-medium text-slate-500">HT des loyers encaissés</span></p>
            <ul className="mt-5 flex-1 space-y-2 text-sm text-slate-700">
              {['Tout Daheemo Pilote', ...SERVICES.map((s) => s.title)].map((t) => (
                <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" />{t}</li>
              ))}
            </ul>
            <Link to="/confier-mon-bien" className="mt-6 rounded-md bg-brand-600 px-5 py-3 text-center text-sm font-semibold text-white hover:bg-brand-700">Confier mon bien</Link>
          </article>
        </section>

        <section className="bg-sand-50 px-4 py-14 sm:px-6" aria-labelledby="titre-simu">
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
                <p className="text-sm font-semibold text-brand-700">Daheemo Gestion (5,9 % HT)</p>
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
        </section>

        <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6" aria-labelledby="titre-serv">
          <h2 id="titre-serv" className="text-2xl font-bold text-ink sm:text-3xl">Ce que couvre Daheemo Gestion</h2>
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
        </section>
      </main>
    </>
  );
}
