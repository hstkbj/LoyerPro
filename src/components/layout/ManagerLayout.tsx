import React, { useCallback, useEffect, useState } from 'react';
import { APPLICATIONS_ENABLED } from '../../lib/features';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Home, Users, FileText, CreditCard, Receipt, Calendar, MessageSquare, BarChart3,
  FileCheck, UserCheck, Bell, BellOff, BellRing, Plus, LogOut, Menu, X, ExternalLink,
  ClipboardCheck, Wrench, Gauge, Inbox, UserPlus, ReceiptText, Gift, Settings, Search,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabase } from '../../services/supabase/client';
import { Logo } from '../ui/Logo';
import { Button } from '../ui/Button';
import { pushSupported, isPushEnabled, enablePush, disablePush } from '../../services/push/pushClient';

type NavItem = { label: string; path: string; icon: React.ComponentType<{ className?: string }> };

const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'Portefeuille',
    items: [
      { label: 'Vue d’ensemble', path: '/gestion', icon: LayoutDashboard },
      { label: 'Biens', path: '/gestion/properties', icon: Home },
      { label: 'Propriétaires', path: '/gestion/owners', icon: UserCheck },
      { label: 'Recherche', path: '/gestion/recherche', icon: Search },
      { label: 'Locataires', path: '/gestion/tenants', icon: Users },
      { label: 'Invitations', path: '/gestion/invitations', icon: UserPlus },
      { label: 'Contrats', path: '/gestion/contracts', icon: FileText },
    ],
  },
  {
    title: 'Finances',
    items: [
      { label: 'Loyers et paiements', path: '/gestion/payments', icon: CreditCard },
      { label: 'Quittances', path: '/gestion/receipts', icon: ReceiptText },
      { label: 'Dépenses', path: '/gestion/expenses', icon: Receipt },
      { label: 'Rappels de loyer', path: '/gestion/reminders', icon: Bell },
      { label: 'Rapports financiers', path: '/gestion/reports', icon: BarChart3 },
    ],
  },
  {
    title: 'Suivi des biens',
    items: [
      { label: 'États des lieux', path: '/gestion/inspections', icon: ClipboardCheck },
      { label: 'Interventions', path: '/gestion/interventions', icon: Wrench },
      { label: 'Compteurs', path: '/gestion/meters', icon: Gauge },
    ],
  },
  {
    title: 'Demandes',
    items: [
      { label: 'Demandes de gestion', path: '/gestion/requests', icon: Inbox },
      ...(APPLICATIONS_ENABLED ? [{ label: 'Candidatures', path: '/gestion/applications', icon: UserCheck }] : []),
      { label: 'Visites', path: '/gestion/visits', icon: Calendar },
      ...(APPLICATIONS_ENABLED ? [{ label: 'Renseignements', path: '/gestion/inquiries', icon: MessageSquare }] : []),
    ],
  },
  {
    title: 'Équipe',
    items: [{ label: 'Documents requis', path: '/gestion/documents', icon: FileCheck }],
  },
  {
    title: 'Compte',
    items: [
      { label: 'Parrainage', path: '/gestion/parrainage', icon: Gift },
      { label: 'Notifications', path: '/gestion/notifications', icon: BellRing },
      { label: 'Paramètres', path: '/gestion/parametres', icon: Settings },
    ],
  },
];
const ALL = NAV.flatMap((g) => g.items);

export function ManagerLayout({ children }: { children: React.ReactNode }) {
  const { profile, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [msg, setMsg] = useState('');
  const [unread, setUnread] = useState(0);

  const loadUnread = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase || !profile) return;
    const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', profile.id).is('read_at', null);
    setUnread(count ?? 0);
  }, [profile?.id]);

  useEffect(() => { isPushEnabled().then(setPushOn).catch(() => undefined); }, []);
  useEffect(() => {
    loadUnread();
    const t = window.setInterval(loadUnread, 60_000);
    return () => window.clearInterval(t);
  }, [loadUnread, location.pathname]);

  const togglePush = async () => {
    setMsg('');
    try {
      if (pushOn) { await disablePush(); setPushOn(false); setMsg('Notifications désactivées sur cet appareil.'); }
      else if (await enablePush()) { setPushOn(true); setMsg('Notifications activées : vous serez prévenu à chaque bien confié.'); }
      else setMsg("Les notifications ne sont pas encore disponibles sur Daheemo.");
    } catch (e: any) { setMsg(e.message || 'Activation impossible.'); }
    window.setTimeout(() => setMsg(''), 6000);
  };

  const isActive = (path: string) => (path === '/gestion' ? location.pathname === '/gestion' || /^\/gestion\/[0-9a-f-]{20,}/i.test(location.pathname) : location.pathname.startsWith(path));
  const current = ALL.find((n) => isActive(n.path));
  const initial = (profile?.full_name || profile?.email || 'G').charAt(0).toUpperCase();

  const link = (item: NavItem, onClick?: () => void) => {
    const Icon = item.icon;
    const active = isActive(item.path);
    return (
      <Link key={item.path} to={item.path} onClick={onClick} aria-current={active ? 'page' : undefined}
        className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-ink'}`}>
        {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-brand-500" />}
        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-brand-600' : 'text-slate-400 group-hover:text-slate-600'}`} />
        <span className="truncate">{item.label}</span>
        {item.path === '/gestion/notifications' && unread > 0 && <span className="ml-auto rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{unread}</span>}
      </Link>
    );
  };

  const nav = (onClick?: () => void) => NAV.map((g) => (
    <div key={g.title}>
      <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">{g.title}</p>
      <div className="space-y-0.5">{g.items.map((i) => link(i, onClick))}</div>
    </div>
  ));

  const logout = async () => { await signOut(); navigate('/login'); };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      <aside className="hidden md:flex md:w-64 flex-col fixed inset-y-0 border-r border-slate-200 bg-white z-30">
        <div className="flex h-16 items-center px-5 border-b border-slate-100">
          <Link to="/gestion" className="flex flex-col gap-0.5" aria-label="Daheemo Mandah">
            <Logo className="[&_svg]:h-7 [&_span]:!text-xl" />
            <span className="pl-9 -mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Espace Gestionnaire</span>
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Navigation gestionnaire">{nav()}</nav>
        <div className="p-3 border-t border-slate-100 space-y-2">
          <Link to="/" target="_blank" className="flex items-center justify-center gap-1.5 w-full py-1.5 text-xs text-slate-500 hover:text-brand-600">
            <span>Voir le site public</span><ExternalLink className="h-3 w-3" />
          </Link>
          <div className="flex items-center justify-between rounded-xl bg-slate-50 p-2">
            <div className="flex items-center gap-2 overflow-hidden">
              <div className="h-8 w-8 shrink-0 rounded-full bg-brand-100 flex items-center justify-center text-xs font-bold text-brand-700">{initial}</div>
              <div className="truncate">
                <p className="text-xs font-semibold text-ink truncate">{profile?.full_name || 'Gestionnaire'}</p>
                <p className="text-[10px] text-slate-500 truncate">{profile?.email}</p>
              </div>
            </div>
            <button onClick={logout} className="p-1.5 text-slate-400 hover:text-brand-600 rounded-md hover:bg-white" title="Déconnexion" aria-label="Déconnexion"><LogOut className="h-4 w-4" /></button>
          </div>
        </div>
      </aside>

      <div className="flex-1 md:pl-64 flex flex-col min-h-screen min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setOpen(!open)} className="md:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Menu" aria-expanded={open}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base font-semibold text-ink truncate">{current?.label || 'Daheemo Mandah'}</h1>
              <p className="hidden sm:block text-[11px] text-slate-400 -mt-0.5">Espace Gestionnaire</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/gestion/notifications" aria-label={`Notifications${unread ? ` (${unread} non lues)` : ''}`} className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50">
              <BellRing className="h-4 w-4" />
              {unread > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[9px] font-bold text-white">{unread}</span>}
            </Link>
            {pushSupported() && (
              <button type="button" onClick={togglePush} aria-pressed={pushOn} aria-label={pushOn ? 'Désactiver les notifications push' : 'Activer les notifications push'}
                title={pushOn ? 'Désactiver les notifications push' : 'Activer les notifications push'}
                className={`h-9 w-9 rounded-lg border flex items-center justify-center transition-colors ${pushOn ? 'border-brand-200 bg-brand-50 text-brand-600' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}>
                {pushOn ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
              </button>
            )}
            <Button size="sm" variant="primary" onClick={() => navigate('/gestion/properties/create')} className="text-xs h-9 shrink-0">
              <Plus className="mr-1 h-3.5 w-3.5" /><span>Nouveau bien</span>
            </Button>
          </div>
        </header>
        {msg && <div role="status" className="border-b border-brand-100 bg-brand-50 px-4 py-2 text-xs text-brand-800 sm:px-6">{msg}</div>}
        {open && (
          <div className="md:hidden border-b border-slate-200 bg-white px-3 py-3 space-y-4">
            {nav(() => setOpen(false))}
            <button onClick={logout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-slate-600 hover:bg-slate-50"><LogOut className="h-4 w-4" /> Déconnexion</button>
          </div>
        )}
        <main className="flex-1 p-4 sm:p-6 min-w-0">{children}</main>
      </div>
    </div>
  );
}
