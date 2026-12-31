import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import { getImpersonation, leaveAccount } from '../../services/admin/impersonation';

const ROLE: Record<string, string> = { owner: 'propriétaire', agency: 'agence', gestionnaire: 'gestionnaire', agent: 'agent', tenant: 'locataire' };

/** Bandeau permanent affiché tant que le super admin est « dans » un compte. */
export function ImpersonationBanner() {
  const imp = getImpersonation();
  const [busy, setBusy] = useState(false);
  if (!imp) return null;
  return (
    <div role="status" className="sticky top-0 z-[100] flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-md">
      <span>Vous êtes dans le compte de <b>{imp.target.name}</b> ({ROLE[imp.target.role] || imp.target.role}). Vos actions sont faites en son nom.</span>
      <button disabled={busy} onClick={() => { setBusy(true); leaveAccount(); }} className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-amber-700 hover:bg-amber-50 disabled:opacity-60"><LogOut className="h-3.5 w-3.5" /> {busy ? 'Sortie…' : 'Quitter ce compte'}</button>
    </div>
  );
}
