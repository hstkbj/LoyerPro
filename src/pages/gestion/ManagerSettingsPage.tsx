import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { PageHeader, Panel } from '../dashboard/operations/shared';
import { AccountSecurityPanel } from '../../components/account/AccountSecurityPanel';
import { dialog } from '../../lib/dialog';

const input = 'w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500';
const label = 'mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500';

/** Paramètres du compte gestionnaire : profil, mot de passe, double authentification. */
export function ManagerSettingsPage() {
  const { profile, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) { setError('Le nom est obligatoire.'); return; }
    setSaving(true);
    const res = await updateProfile({ full_name: fullName.trim(), phone: phone.trim() });
    setSaving(false);
    if (res.error) setError(res.error);
    else await dialog.alert('Profil enregistré.');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Paramètres" description="Votre profil, votre mot de passe et la sécurité de votre compte." />
      <form onSubmit={save}>
        <Panel title="Mon profil">
          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">{error}</div>}
          <div><label className={label}>Nom complet</label><input className={input} value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
          <div><label className={label}>E-mail</label><input className={`${input} bg-slate-50 text-slate-500`} value={profile?.email || ''} readOnly /></div>
          <div><label className={label}>Téléphone / WhatsApp</label><input className={input} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" /></div>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"><Save className="h-4 w-4" /> {saving ? 'Enregistrement…' : 'Enregistrer'}</button>
        </Panel>
      </form>
      <AccountSecurityPanel />
    </div>
  );
}
