import React, { useState } from 'react';
import { LogIn } from 'lucide-react';
import { enterAccount } from '../../services/admin/impersonation';
import { dialog } from '../../lib/dialog';

export function EnterAccountButton({ userId, name, className = '' }: { userId: string; name: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!(await dialog.confirm(`Entrer dans le compte de ${name} ? Vous verrez exactement ce qu’il voit. Cette entrée est enregistrée.`))) return;
    setBusy(true);
    try { await enterAccount(userId); } catch (e: any) { setBusy(false); await dialog.alert(e.message); }
  };
  return <button type="button" disabled={busy} onClick={go} className={`inline-flex items-center gap-1.5 rounded-md bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-60 ${className}`}><LogIn className="h-3.5 w-3.5" /> {busy ? 'Entrée…' : 'Entrer'}</button>;
}
