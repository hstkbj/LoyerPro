import { TenantReportsCard } from './TenantReportsCard';
import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Clock, LogOut, Mail, MapPin, Phone, User, Wallet, XCircle, CheckCircle2, MessageCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabase } from '../../services/supabase/client';
import { Logo } from '../../components/ui/Logo';
import { fcfa } from '../../lib/rentMonths';
import { TenantSpacePage } from '../public/TenantSpacePage';

interface Me {
  status: 'none' | 'pending' | 'approved' | 'rejected';
  profile: { full_name: string; phone: string; email?: string; profession?: string; move_in_date?: string; pay_online?: boolean };
  housing?: { label: string; kind: string; rooms: number | null; rent: number; charges: number; total: number; due_day: number; property_title: string; property_type: string; neighborhood: string; city: string; address: string };
  owner?: { name: string; full_name: string; phone: string; email: string };
  access_token?: string | null;
}

const Row = ({ k, v }: { k: string; v?: React.ReactNode }) => v ? (
  <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-slate-500">{k}</dt><dd className="text-right font-medium text-slate-900">{v}</dd></div>
) : null;
const Card = ({ icon: Icon, title, children }: { icon: any; title: string; children: React.ReactNode }) => (
  <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
    <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900"><Icon className="h-4 w-4 text-brand-600" />{title}</h2>
    <dl className="divide-y divide-slate-100">{children}</dl>
  </section>
);

/** Tableau de bord du locataire : compte créé automatiquement par le lien d'invitation. */
export function TenantAccountPage() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const sb = getSupabase();
        const { data } = await sb!.auth.getSession();
        const r = await fetch('/api/me/tenant', { headers: { Authorization: `Bearer ${data.session?.access_token || ''}` } });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'Chargement impossible.');
        setMe(j);
      } catch (e: any) { setError(e.message); }
    })();
  }, []);

  const h = me?.housing;
  const place = h ? [h.neighborhood, h.city].filter(Boolean).join(', ') : '';
  const wa = me?.owner?.phone ? `https://wa.me/${me.owner.phone.replace(/\D/g, '')}` : '';

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
        <Logo />
        <button onClick={async () => { await signOut(); navigate('/login'); }} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"><LogOut className="h-3.5 w-3.5" /> Déconnexion</button>
      </header>
      <main className="mx-auto max-w-xl space-y-4 p-4 sm:p-6">
        {!me && !error && <div className="h-48 animate-pulse rounded-xl bg-slate-200" />}
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}
        {me && (
          <>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Espace locataire</p>
              <h1 className="font-display text-xl font-bold text-ink">Bonjour {me.profile.full_name.split(' ')[0]}</h1>
            </div>

            {me.status === 'pending' && (
              <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <Clock className="mt-0.5 h-5 w-5 shrink-0" />
                <div><b>Demande en cours de validation.</b> {me.owner?.name || 'Votre bailleur'} vérifie votre dossier. Vous serez prévenu dès qu'il sera validé : vos quittances et le paiement du loyer apparaîtront ici.</div>
              </div>
            )}
            {me.status === 'approved' && (
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /><div><b>Dossier validé.</b> Vous êtes enregistré(e) dans votre logement.</div></div>
            )}
            {me.status === 'rejected' && (
              <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><XCircle className="mt-0.5 h-5 w-5 shrink-0" /><div><b>Demande non retenue.</b> Contactez votre bailleur pour plus d'informations.</div></div>
            )}
            {me.status === 'none' && <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Aucun logement n'est rattaché à ce compte pour le moment.</div>}

            {h && (
              <Card icon={Building2} title="Mon logement">
                <Row k="Logement" v={h.label} />
                <Row k="Bien" v={h.property_title} />
                <Row k="Chambres" v={h.rooms ? `${h.rooms}` : undefined} />
                <Row k="Quartier" v={place} />
                <Row k="Adresse" v={h.address} />
                <Row k="Loyer" v={fcfa(h.rent)} />
                <Row k="Charges" v={h.charges ? fcfa(h.charges) : undefined} />
                <Row k="Total mensuel" v={<b>{fcfa(h.total)}</b>} />
                <Row k="Date d'encaissement" v={`le ${h.due_day} de chaque mois`} />
              </Card>
            )}

            {me.owner?.name && (
              <Card icon={User} title="Mon propriétaire">
                <Row k="Nom" v={me.owner.name} />
                <Row k="Téléphone" v={me.owner.phone && <a className="text-brand-700 underline" href={`tel:${me.owner.phone}`}>{me.owner.phone}</a>} />
                <Row k="E-mail" v={me.owner.email} />
                {wa && <div className="pt-2"><a href={wa} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><MessageCircle className="h-3.5 w-3.5 text-emerald-600" />Écrire sur WhatsApp</a></div>}
              </Card>
            )}

            <Card icon={User} title="Mes informations">
              <Row k="Nom" v={me.profile.full_name} />
              <Row k="Téléphone" v={me.profile.phone} />
              <Row k="E-mail" v={me.profile.email} />
              <Row k="Profession" v={me.profile.profession} />
              <Row k="Date d'entrée" v={me.profile.move_in_date && new Date(me.profile.move_in_date).toLocaleDateString('fr-FR')} />
            </Card>

            {me.status === 'approved' && <TenantReportsCard moveIn={me.profile.move_in_date} />}

            {me.status === 'approved' && me.access_token && <TenantSpacePage tokenProp={me.access_token} embedded />}
          </>
        )}
      </main>
    </div>
  );
}
