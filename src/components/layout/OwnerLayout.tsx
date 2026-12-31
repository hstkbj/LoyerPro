import React, { useEffect, useState } from 'react';
import { APPLICATIONS_ENABLED } from '../../lib/features';
import { MANDAH_ENABLED } from '../../lib/features';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Home,
  Users,
  FileText,
  CreditCard,
  Receipt,
  Calendar,
  MessageSquare,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Plus,
  ShieldAlert,
  BellRing,
  ClipboardCheck,
  Wrench,
  Gauge,
  UserCheck,
  Sparkles,
  Bell,
  BellOff,
  UserPlus,
  ReceiptText,
  Gift,
  FileBadge,
  Search as SearchIcon,
  Users2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../ui/Button';
import { Logo } from '../ui/Logo';
import { pilothOnboarding } from '../../services/piloth/pilothService';
import { pushSupported, isPushEnabled, enablePush, disablePush } from '../../services/push/pushClient';

interface OwnerLayoutProps {
  children: React.ReactNode;
}

type NavItem = { label: string; path: string; icon: React.ComponentType<{ className?: string }> };
type NavGroup = { title: string; items: NavItem[] };

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Pilotage',
    items: [
      { label: 'Tableau de bord', path: '/dashboard', icon: LayoutDashboard },
      { label: 'Rapports & Bilans', path: '/dashboard/reports', icon: BarChart3 },
      { label: 'Rapports annuels', path: '/dashboard/rapports', icon: FileBadge },
    ],
  },
  {
    title: 'Patrimoine',
    items: [
      { label: 'Mes Biens', path: '/dashboard/properties', icon: Home },
      { label: 'Locataires', path: '/dashboard/tenants', icon: Users },
      { label: 'Invitations', path: '/dashboard/invitations', icon: UserPlus },
      { label: 'Contrats', path: '/dashboard/contracts', icon: FileText },
    ],
  },
  {
    title: 'Finances',
    items: [
      { label: 'Paiements / Loyers', path: '/dashboard/payments', icon: CreditCard },
      { label: 'Quittances', path: '/dashboard/receipts', icon: ReceiptText },
      { label: 'Rappels de loyer', path: '/dashboard/reminders', icon: BellRing },
      { label: 'Dépenses', path: '/dashboard/expenses', icon: Receipt },
    ],
  },
  {
    title: 'Vie du bien',
    items: [
      { label: 'États des lieux', path: '/dashboard/inspections', icon: ClipboardCheck },
      { label: 'Interventions', path: '/dashboard/interventions', icon: Wrench },
      { label: 'Compteurs', path: '/dashboard/meters', icon: Gauge },
    ],
  },
  {
    title: 'Demandes',
    items: [
      ...(APPLICATIONS_ENABLED ? [{ label: 'Candidatures', path: '/dashboard/applications', icon: UserCheck }] : []),
      { label: 'Demandes de Visite', path: '/dashboard/visits', icon: Calendar },
      ...(APPLICATIONS_ENABLED ? [{ label: 'Renseignements', path: '/dashboard/inquiries', icon: MessageSquare }] : []),
    ],
  },
  {
    title: 'Compte',
    items: [
      ...(MANDAH_ENABLED ? [{ label: 'Services Daheemo', path: '/dashboard/services', icon: Sparkles }] : []),
      { label: 'Recherche', path: '/dashboard/recherche', icon: SearchIcon },
      { label: 'Personnes déléguées', path: '/dashboard/delegations', icon: Users2 },
      { label: 'Parrainage', path: '/dashboard/parrainage', icon: Gift },
      { label: 'Paramètres', path: '/dashboard/settings', icon: Settings },
    ],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function OwnerLayout({ children }: OwnerLayoutProps) {
  const { profile, signOut, isSuperAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [pushMsg, setPushMsg] = useState('');

  useEffect(() => {
    isPushEnabled().then(setPushOn).catch(() => undefined);
  }, []);

  // Inscription Piloth avec confirmation d'e-mail : le bien saisi est enregistré à la première connexion.
  useEffect(() => {
    if (profile?.id) pilothOnboarding.applyPending(profile.id).then((done) => { if (done) navigate('/dashboard/invitations'); }).catch(() => undefined);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  const togglePush = async () => {
    setPushMsg('');
    try {
      if (pushOn) { await disablePush(); setPushOn(false); setPushMsg('Notifications désactivées sur cet appareil.'); }
      else if (await enablePush()) { setPushOn(true); setPushMsg('Notifications activées sur cet appareil.'); }
      else setPushMsg("Les notifications ne sont pas encore disponibles sur Daheemo.");
    } catch (e: any) { setPushMsg(e.message || 'Activation impossible.'); }
    window.setTimeout(() => setPushMsg(''), 5000);
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/auth/login');
  };

  const roleLabel = 'Espace Propriétaire';
  const isActive = (path: string) => location.pathname === path;
  const current = ALL_ITEMS.find((n) => isActive(n.path));
  const initial = (profile?.full_name || profile?.email || 'U').charAt(0).toUpperCase();

  const renderLink = (item: NavItem, onClick?: () => void) => {
    const Icon = item.icon;
    const active = isActive(item.path);
    return (
      <Link
        key={item.path}
        to={item.path}
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={`group relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
          active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-ink'
        }`}
      >
        {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r-full bg-brand-500" />}
        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-brand-600' : 'text-slate-400 group-hover:text-slate-600'}`} />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Sidebar desktop */}
      <aside className="hidden md:flex md:w-64 flex-col fixed inset-y-0 border-r border-slate-200 bg-white z-30">
        <div className="flex h-16 items-center px-5 border-b border-slate-100">
          <Link to="/dashboard" className="flex flex-col gap-0.5" aria-label="Daheemo – tableau de bord">
            <Logo className="[&_svg]:h-7 [&_span]:!text-xl" />
            <span className="pl-9 -mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {roleLabel}
            </span>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Navigation principale">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </p>
              <div className="space-y-0.5">{group.items.map((item) => renderLink(item))}</div>
            </div>
          ))}

          {isSuperAdmin && (
            <div className="pt-4 border-t border-slate-100">
              <Link
                to="/superadmin/dashboard"
                className="flex items-center gap-3 rounded-lg border border-ink/10 bg-ink px-3 py-2 text-[13px] font-medium text-white hover:bg-slate-800 transition-colors"
              >
                <ShieldAlert className="h-4 w-4 text-brand-300" />
                <span>Console SuperAdmin</span>
              </Link>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-2">
          <Link
            to="/"
            target="_blank"
            className="flex items-center justify-center gap-1.5 w-full py-1.5 text-xs text-slate-500 hover:text-brand-600 transition-colors"
          >
            <span>Voir le site public</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
          <div className="flex items-center justify-between rounded-xl bg-slate-50 p-2">
            <div className="flex items-center gap-2 overflow-hidden">
              <div className="h-8 w-8 shrink-0 rounded-full bg-brand-100 flex items-center justify-center text-xs font-bold text-brand-700">
                {initial}
              </div>
              <div className="truncate">
                <p className="text-xs font-semibold text-ink truncate">{profile?.full_name || 'Utilisateur'}</p>
                <p className="text-[10px] text-slate-500 truncate">{profile?.email}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="p-1.5 text-slate-400 hover:text-brand-600 rounded-md hover:bg-white transition-colors"
              title="Déconnexion"
              aria-label="Déconnexion"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Zone principale */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 backdrop-blur px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(!mobileOpen)}
              className="md:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link to="/dashboard" className="md:hidden" aria-label="Daheemo">
              <Logo showText={false} className="[&_svg]:h-8" />
            </Link>
            <div className="min-w-0">
              <h1 className="font-display text-base font-semibold text-ink truncate">
                {current?.label || 'Espace Gestion'}
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-400 -mt-0.5">{roleLabel}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
          {pushSupported() && (
            <button
              type="button"
              onClick={togglePush}
              title={pushOn ? 'Désactiver les notifications' : 'Activer les notifications'}
              aria-label={pushOn ? 'Désactiver les notifications' : 'Activer les notifications'}
              aria-pressed={pushOn}
              className={`relative h-9 w-9 rounded-lg border transition-colors flex items-center justify-center ${pushOn ? 'border-brand-200 bg-brand-50 text-brand-600' : 'border-slate-200 text-slate-500 hover:bg-slate-50'}`}
            >
              {pushOn ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
            </button>
          )}
          <Button
            size="sm"
            variant="primary"
            onClick={() => navigate('/dashboard/properties/new')}
            className="text-xs h-9 shrink-0"
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            <span>Nouveau bien</span>
          </Button>
          </div>
        </header>
        {pushMsg && (
          <div role="status" className="border-b border-brand-100 bg-brand-50 px-4 py-2 text-xs text-brand-800 sm:px-6">{pushMsg}</div>
        )}

        {mobileOpen && (
          <div className="md:hidden border-b border-slate-200 bg-white px-3 py-3 max-h-[70vh] overflow-y-auto space-y-4">
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </p>
                <div className="space-y-0.5">{group.items.map((item) => renderLink(item, () => setMobileOpen(false)))}</div>
              </div>
            ))}
            {isSuperAdmin && (
              <Link
                to="/superadmin/dashboard"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-lg bg-ink px-3 py-2 text-[13px] font-medium text-white"
              >
                <ShieldAlert className="h-4 w-4 text-brand-300" />
                <span>Console SuperAdmin</span>
              </Link>
            )}
            <div className="pt-2 border-t border-slate-100 flex justify-between items-center text-xs px-3">
              <span className="text-slate-500 truncate">{profile?.email}</span>
              <button onClick={handleLogout} className="text-brand-600 font-semibold">
                Déconnexion
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0">{children}</main>
      </div>
    </div>
  );
}
