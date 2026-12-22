import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, ExternalLink, Settings, Menu, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Logo } from '../ui/Logo';

export function AgentLayout({ children }: { children: React.ReactNode }) {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | TouchEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('touchstart', close); };
  }, [open]);

  const logout = async () => { await signOut(); navigate('/login'); };
  const item = 'flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-slate-700 hover:bg-slate-50';

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur sm:px-6">
        <Link to="/agent" aria-label="Espace agent Daheemo" className="flex flex-col"><Logo className="[&_svg]:h-7 [&_span]:!text-xl" /></Link>

        {/* Ordinateur / tablette */}
        <div className="hidden items-center gap-2 sm:flex">
          <Link to="/properties" target="_blank" className="flex items-center gap-1 text-xs text-slate-500 hover:text-brand-600">Voir les annonces <ExternalLink className="h-3 w-3" /></Link>
          <Link to="/agent/parametres" className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"><Settings className="h-3.5 w-3.5" /> Paramètres</Link>
          <button onClick={logout} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"><LogOut className="h-3.5 w-3.5" /> Déconnexion</button>
        </div>

        {/* Mobile : icône menu */}
        <div ref={ref} className="relative sm:hidden">
          <button onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open} className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          {open && (
            <div className="absolute right-0 top-12 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
              <Link to="/agent/parametres" className={item}><Settings className="h-4 w-4 text-slate-400" /> Paramètres</Link>
              <Link to="/properties" target="_blank" className={item}><ExternalLink className="h-4 w-4 text-slate-400" /> Voir les annonces</Link>
              <button onClick={logout} className={`${item} border-t border-slate-100 text-rose-600`}><LogOut className="h-4 w-4" /> Déconnexion</button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-4 sm:p-6">{children}</main>
    </div>
  );
}
