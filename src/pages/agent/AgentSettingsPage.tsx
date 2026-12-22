import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Save } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabase } from '../../services/supabase/client';
import { Panel } from '../dashboard/operations/shared';
import { dialog } from '../../lib/dialog';

const input = 'w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500';
const label = 'mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500';
const primary = 'inline-flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60';

export function AgentSettingsPage() {
  const { profile, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [agencyName, setAgencyName] = useState(profile?.agency_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [city, setCity] = useState(profile?.city || '');
  const [neighborhood, setNeighborhood] = useState(profile?.neighborhood || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [pwd, setPwd] = useState('');
  const [pwd2, setPwd2] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) { setError('Le nom est obligatoire.'); return; }
    if (phone.replace(/\D/g, '').length < 8) { setError('Numéro WhatsApp invalide.'); return; }
    setSaving(true);
    const res = await updateProfile({
      full_name: fullName.trim(),
      agency_name: agencyName.trim(),
      phone: phone.trim(),
      city: city.trim(),
      neighborhood: neighborhood.trim() || null,
    });
    setSaving(false);
    if (res.error) setError(res.error);
    else await dialog.alert('Vos informations ont été enregistrées. Elles apparaissent sur vos annonces.');
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwd.length < 6) { await dialog.alert('Le mot de passe doit contenir au moins 6 caractères.'); return; }
    if (pwd !== pwd2) { await dialog.alert('Les deux mots de passe ne correspondent pas.'); return; }
    const sb = getSupabase();
    if (!sb) return;
    setPwdBusy(true);
    const { error: err } = await sb.auth.updateUser({ password: pwd });
    setPwdBusy(false);
    if (err) { await dialog.alert(err.message); return; }
    setPwd(''); setPwd2('');
    await dialog.alert('Mot de passe modifié.');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link to="/agent" className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-ink"><ArrowLeft className="h-3.5 w-3.5" /> Retour au tableau de bord</Link>
        <h1 className="font-display text-xl font-bold text-ink">Paramètres</h1>
        <p className="text-xs text-slate-500">Ces informations s'affichent sur vos annonces (nom de l'agence et bouton WhatsApp).</p>
      </div>

      <form onSubmit={save}>
        <Panel title="Informations de l'agence">
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
          <div><label className={label}>Nom de l'agence</label><input className={input} value={agencyName} onChange={(e) => setAgencyName(e.target.value)} placeholder="Ex. LOB Immobilier" /></div>
          <div><label className={label}>Nom du responsable / agent</label><input className={input} value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
          <div><label className={label}>Numéro WhatsApp</label><input className={input} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="+229 01 00 00 00 00" /></div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className={label}>Ville</label><input className={input} value={city} onChange={(e) => setCity(e.target.value)} /></div>
            <div><label className={label}>Quartier</label><input className={input} value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} /></div>
          </div>
          <button type="submit" className={primary} disabled={saving}><Save className="h-4 w-4" /> {saving ? 'Enregistrement…' : 'Enregistrer'}</button>
        </Panel>
      </form>

      <form onSubmit={changePassword}>
        <Panel title="Mot de passe">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className={label}>Nouveau mot de passe</label><input type="password" className={input} value={pwd} onChange={(e) => setPwd(e.target.value)} autoComplete="new-password" /></div>
            <div><label className={label}>Confirmer</label><input type="password" className={input} value={pwd2} onChange={(e) => setPwd2(e.target.value)} autoComplete="new-password" /></div>
          </div>
          <button type="submit" className={primary} disabled={pwdBusy || !pwd}>{pwdBusy ? 'Modification…' : 'Changer le mot de passe'}</button>
        </Panel>
      </form>
    </div>
  );
}
