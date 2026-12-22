import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, ExternalLink, Settings } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Logo } from '../ui/Logo';

export function AgentLayout({ children }: { children: React.ReactNode }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
        <Link to="/agent" aria-label="Espace agent Daheemo" className="flex flex-col"><Logo className="[&_svg]:h-7 [&_span]:!text-xl" /></Link>
        <div className="flex items-center gap-2">
          <Link to="/properties" target="_blank" className="hidden items-center gap-1 text-xs text-slate-500 hover:text-brand-600 sm:flex">Voir les annonces <ExternalLink className="h-3 w-3" /></Link>
          <Link to="/agent/parametres" className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"><Settings className="h-3.5 w-3.5" /> Paramètres</Link>
          <button onClick={async () => { await signOut(); navigate('/login'); }} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"><LogOut className="h-3.5 w-3.5" /> Déconnexion</button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4 sm:p-6">{children}</main>
    </div>
  );
}
