import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, Coins, FileText, Gift, Handshake, UserCheck } from 'lucide-react';
import { Seo } from '../../components/seo/Seo';
import { useAuth } from '../../contexts/AuthContext';
import { fcfa, useReferralRates } from '../../lib/referral';

export function ReferralInfoPage() {
  const { user, isSuperAdmin, isManager, isAgent, isTenant } = useAuth();
  const { level1, level2 } = useReferralRates();
  const [rents, setRents] = useState('500000');
  const total = Number(rents.replace(/\D/g, '')) || 0;
  const isOwner = !!user && !isSuperAdmin && !isManager && !isAgent && !isTenant;
  const ctaTo = isOwner ? '/dashboard/parrainage' : '/register';
  const ctaLabel = isOwner ? 'Accéder à mon espace parrainage' : 'Créer mon compte Piloth pour parrainer';

  const faq: { q: string; a: React.ReactNode }[] = [
    { q: 'Comment fonctionne le parrainage PILOTH ?', a: (
      <ol className="list-decimal space-y-1 pl-5">
        <li>Vous êtes propriétaire inscrit sur PILOTH : vous avez votre lien de parrainage personnel.</li>
        <li>Vous envoyez ce lien au propriétaire que vous connaissez.</li>
        <li>Le propriétaire s'inscrit sur PILOTH via votre lien.</li>
        <li>Depuis votre espace, vous suivez en temps réel : le propriétaire inscrit, le nombre de ses biens, et vos gains potentiels.</li>
        <li>Quand un bien se libère et que nous trouvons un nouveau locataire, vous touchez votre commission.</li>
      </ol>) },
    { q: 'Comment est-ce que je gagne concrètement ?', a: (
      <>
        <p>Vous gagnez uniquement quand nous relouons un bien du propriétaire parrainé. Le nouveau locataire paie une commission de location. Vous recevez <strong>jusqu'à {level1} % de cette commission</strong>, pour ce bien précis.</p>
        <p className="mt-2">C'est un paiement <strong>unique par bien</strong>. Si le même appartement se libère une 2ème fois, vous ne gagnez plus sur cet appartement.</p>
      </>) },
    { q: 'Combien je peux gagner ? Exemple clair', a: (
      <>
        <p>Un propriétaire a une maison de 6 appartements :</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5">
          <li>2 appartements de 1 chambre salon à 40.000 FCFA : {fcfa(40000 * level1 / 100)} chacun</li>
          <li>2 appartements de 2 chambres salon à 70.000 FCFA : {fcfa(70000 * level1 / 100)} chacun</li>
          <li>2 appartements de 3 chambres salon à 100.000 FCFA : {fcfa(100000 * level1 / 100)} chacun</li>
        </ul>
        <p className="mt-2">Total maximum sur cette maison : <strong>{fcfa(2 * (40000 + 70000 + 100000) * level1 / 100)}</strong>, payés au fur et à mesure que chaque appartement est reloué une première fois. Si les appartements de 40.000 tournent 3 fois et ceux de 100.000 ne bougent pas, vous ne serez payé que pour la 1ère relocation des 40.000 ; vous attendrez la relocation des autres pour toucher le reste.</p>
      </>) },
    { q: 'Que se passe-t-il si le même propriétaire confie un autre bien plus tard ?', a: <p>Vous êtes le parrain de ce propriétaire <strong>à vie</strong>. Si ce même propriétaire ajoute un nouveau bien sur PILOTH (une autre maison, une boutique, un magasin…), vous gagnerez encore jusqu'à {level1} % lors de la première relocation de ce nouveau bien. Vous n'avez rien à refaire, c'est automatique.</p> },
    { q: 'Puis-je parrainer un ami ?', a: (
      <>
        <p>Oui. Vous pouvez inviter un autre propriétaire à parrainer à son tour. S'il parraine un propriétaire, lui gagne jusqu'à {level1} % et <strong>vous gagnez jusqu'à {level2} %</strong> sur les relocations de ce même propriétaire.</p>
        <p className="mt-2">Exemple : votre ami ramène un propriétaire à 500.000 FCFA de loyers totaux. Votre gain potentiel niveau 2 = {fcfa(500000 * level2 / 100)}. Le parrainage s'arrête au niveau 2 : il n'y a pas de niveau 3.</p>
      </>) },
    { q: 'Qui peut parrainer ?', a: <p>Tout propriétaire inscrit sur PILOTH, pour tout propriétaire qu'il connaît.</p> },
  ];

  const conditions = [
    ['Connaissance directe', "Vous devez connaître personnellement le propriétaire et avoir son accord pour le recommander."],
    ['Premier arrivé, premier servi', "Si un propriétaire est déjà inscrit sur PILOTH, ou déjà parrainé par une autre personne, le parrainage ne peut pas être réattribué. Le premier parrain reste son parrain à vie."],
    ['Inscription via votre lien', "Le propriétaire doit obligatoirement s'inscrire via votre lien personnel pour que le parrainage soit comptabilisé."],
    ['Paiement après encaissement', "Votre commission est déclenchée uniquement après que le nouveau locataire a effectivement payé sa commission de location à PILOTH."],
    ['Un gain par bien', "Chaque appartement, maison, boutique ou magasin ne génère qu'un seul paiement de parrainage, lors de sa première relocation via PILOTH."],
    ['Transparence', "Tous vos parrainages, gains potentiels et gains payés sont visibles dans votre espace."],
  ];

  return (
    <>
      <Seo title="Parrainage Piloth" description={`Recommandez PILOTH à d'autres propriétaires et gagnez jusqu'à ${level1} % de la commission à chaque relocation.`} path="/parrainage" />

      <section className="bg-gradient-to-b from-brand-50 to-white">
        <div className="mx-auto max-w-4xl px-4 py-12 text-center sm:px-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-brand-700 shadow-xs"><Gift className="h-3.5 w-3.5" /> Programme de parrainage</span>
          <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Gagnez de l'argent en recommandant <span className="text-brand-600">PILOTH</span> aux propriétaires</h1>
          <p className="mx-auto mt-4 max-w-2xl text-slate-600">Vous connaissez un propriétaire qui loue un bien ? Recommandez-lui PILOTH et gagnez <strong>jusqu'à {level1} % de commission</strong> à chaque fois que nous relouons un de ses biens.</p>
          <Link to={ctaTo} className="mt-6 inline-flex h-12 items-center justify-center rounded-lg bg-brand-600 px-7 text-sm font-semibold text-white hover:bg-brand-700">{ctaLabel}</Link>
        </div>
      </section>

      <div className="mx-auto max-w-4xl space-y-12 px-4 pb-16 sm:px-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-xl font-bold text-ink">PILOTH, c'est quoi ?</h2>
          <p className="mt-2 text-sm text-slate-600"><strong>PILOTH</strong> est le logiciel de gestion locative de <strong>Daheemo</strong> qui s'occupe de tout pour le propriétaire : papiers, encaissement des loyers, relances, quittances, bail, états des lieux, visites et recherche de nouveaux locataires. Le propriétaire gère en toute tranquillité, sans stress.</p>
          <p className="mt-3 text-sm text-slate-600">C'est valable pour <strong>tous les types de biens</strong> : appartement, maison, entrée personnelle, boutique, magasin, etc. Si le propriétaire a plusieurs biens ensemble, vous gagnez sur chacun d'eux. Si c'est un bien unique, vous gagnez sur ce bien unique.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {[[UserCheck, 'Vous recommandez', 'Un propriétaire qui loue un bien'], [Handshake, 'PILOTH fait le travail', 'Gestion complète, de A à Z'], [Coins, 'Vous êtes payé', 'Votre commission à chaque relocation']].map(([Icon, t, d], i) => {
              const I = Icon as typeof Coins;
              return <div key={i} className="rounded-xl bg-brand-50/60 p-4"><I className="h-5 w-5 text-brand-600" /><p className="mt-2 text-sm font-semibold text-ink">{i + 1}. {t as string}</p><p className="text-xs text-slate-600">{d as string}</p></div>;
            })}
          </div>
        </section>

        <section className="rounded-2xl bg-brand-600 p-6 text-white">
          <h2 className="font-display text-xl font-bold">Simulez vos gains</h2>
          <label className="mt-3 block text-xs font-semibold uppercase tracking-wider text-brand-100" htmlFor="sim">Total des loyers du propriétaire parrainé (FCFA / mois)</label>
          <input id="sim" inputMode="numeric" value={total ? total.toLocaleString('fr-FR') : ''} onChange={(e) => setRents(e.target.value)} className="mt-1 w-full rounded-md border-0 px-3 py-2 text-ink sm:max-w-xs" />
          <p className="mt-4 text-sm">{fcfa(total)} × {level1} % = <strong className="text-2xl">{fcfa(total * level1 / 100)}</strong> de gains potentiels</p>
          <p className="mt-1 text-xs text-brand-100">Répartis bien par bien, au fur et à mesure des relocations.</p>
        </section>

        <section>
          <h2 className="font-display text-xl font-bold text-ink">Questions fréquentes</h2>
          <div className="mt-4 space-y-2">
            {faq.map((f, i) => (
              <details key={i} className="group rounded-xl border border-slate-200 bg-white p-4" open={i === 0}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold text-ink">
                  <span>{i + 1}. {f.q}</span><ChevronDown className="h-4 w-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
                </summary>
                <div className="mt-3 text-sm text-slate-600">{f.a}</div>
              </details>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold text-ink"><FileText className="h-5 w-5 text-brand-600" /> Conditions du parrainage</h2>
          <ol className="mt-4 space-y-3">
            {conditions.map(([t, d], i) => (
              <li key={t} className="flex gap-3 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /><span className="text-slate-600"><strong className="text-ink">{i + 1}. {t} :</strong> {d}</span></li>
            ))}
          </ol>
          <div className="mt-6 text-center"><Link to={ctaTo} className="inline-flex h-11 items-center justify-center rounded-lg border border-brand-600 px-6 text-sm font-semibold text-brand-700 hover:bg-brand-50">{ctaLabel}</Link></div>
        </section>
      </div>
    </>
  );
}
