import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  LogIn,
  Building,
  DollarSign,
  Percent,
  Gift,
  FileCheck,
  Megaphone,
  Settings,
  ArrowLeft,
  LogOut,
  Menu,
  X,
  BarChart3,
  Send,
  Plug,
  HardDrive,
  Briefcase,
  UserCog,
  BadgeCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { Logo } from '../ui/Logo';

interface SuperAdminLayoutProps {
  children: React.ReactNode;
}

type NavItem = { label: string; path: string; icon: React.ComponentType<{ className?: string }> };

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Plateforme',
    items: [
      { label: 'Vue Globale', path: '/superadmin/dashboard', icon: LayoutDashboard },
      { label: 'Tous les Biens', path: '/superadmin/properties', icon: Building },
    ],
  },
  {
    title: 'Daheemo Mandah',
    items: [
      { label: 'Biens confiés', path: '/superadmin/gestion', icon: Briefcase },
      { label: 'Gestionnaires', path: '/superadmin/gestionnaires', icon: UserCog },
      { label: 'Comptes (entrer)', path: '/superadmin/comptes', icon: LogIn },
      { label: 'Agents immobiliers', path: '/superadmin/agents', icon: BadgeCheck },
      { label: 'Propriétaires & validation', path: '/superadmin/users', icon: Users },
      { label: 'Documents requis', path: '/superadmin/documents', icon: FileCheck },
    ],
  },
  {
    title: 'Revenus',
    items: [
      { label: 'Transactions FedaPay', path: '/superadmin/payments', icon: DollarSign },
      { label: 'Commissions & Gestion', path: '/superadmin/commissions', icon: Percent },
      { label: 'Parrainage Piloth', path: '/superadmin/parrainage', icon: Gift },
    ],
  },
  {
    title: 'Croissance',
    items: [
      { label: 'Demandes & parrainage', path: '/superadmin/leads', icon: Megaphone },
      { label: 'Analytique (Google)', path: '/superadmin/analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Communication',
    items: [
      { label: 'Communications', path: '/superadmin/communications', icon: Send },
      { label: 'Intégrations', path: '/superadmin/integrations', icon: Plug },
    ],
  },
  {
    title: 'Système',
    items: [
      { label: 'Gestion des données', path: '/superadmin/data', icon: HardDrive },
      { label: 'Configuration & SQL', path: '/superadmin/settings', icon: Settings },
    ],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export function SuperAdminLayout({ children }: SuperAdminLayoutProps) {
  const { profile, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await signOut();
    navigate('/login');
  };

  const current = ALL_ITEMS.find((n) => n.path === location.pathname);

  const renderLink = (item: NavItem, onClick?: () => void) => {
    const Icon = item.icon;
    const active = location.pathname === item.path;
    return (
      <Link
        key={item.path}
        to={item.path}
        onClick={onClick}
        aria-current={active ? 'page' : undefined}
        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
          active ? 'bg-brand-600 text-white shadow-sm' : 'text-slate-300 hover:bg-white/5 hover:text-white'
        }`}
      >
        <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
        <span className="truncate">{item.label}</span>
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row text-ink">
      {/* Sidebar anthracite */}
      <aside className="hidden md:flex md:w-64 flex-col fixed inset-y-0 bg-ink text-white z-30">
        <div className="flex h-16 items-center px-5 border-b border-white/10">
          <Link to="/superadmin/dashboard" className="flex flex-col gap-0.5" aria-label="Daheemo – console">
            <Logo light className="[&_svg]:h-7 [&_span]:!text-xl" />
            <span className="pl-9 -mt-1 text-[10px] font-semibold uppercase tracking-wider text-brand-300">
              Console admin
            </span>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Navigation administration">
          {NAV_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {group.title}
              </p>
              <div className="space-y-0.5">{group.items.map((item) => renderLink(item))}</div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            onClick={() => navigate('/dashboard')}
            className="w-full flex items-center justify-center gap-2 py-2 text-xs text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retour Espace Bailleur</span>
          </button>
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 text-xs font-medium text-white bg-white/10 rounded-lg hover:bg-brand-600 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>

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
            <Link to="/superadmin/dashboard" className="md:hidden" aria-label="Daheemo">
              <Logo showText={false} className="[&_svg]:h-8" />
            </Link>
            <div className="flex items-center gap-2 min-w-0">
              <span className="hidden sm:inline-block rounded-full bg-brand-50 border border-brand-200 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-700">
                Console admin
              </span>
              <h1 className="font-display text-base font-semibold text-ink truncate">
                {current?.label || 'Administration'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-500 hidden sm:inline">{profile?.email}</span>
            <span className="h-2 w-2 rounded-full bg-emerald-500" title="Système opérationnel" />
            <button
              onClick={handleLogout}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-500 hover:text-brand-600 hover:bg-brand-50 transition-colors"
              title="Déconnexion"
              aria-label="Déconnexion"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {mobileOpen && (
          <div className="md:hidden bg-ink text-white p-3 space-y-4 max-h-[70vh] overflow-y-auto">
            {NAV_GROUPS.map((group) => (
              <div key={group.title}>
                <p className="px-3 mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  {group.title}
                </p>
                <div className="space-y-0.5">{group.items.map((item) => renderLink(item, () => setMobileOpen(false)))}</div>
              </div>
            ))}
            <div className="border-t border-white/10 pt-2">
              <button
                onClick={() => { setMobileOpen(false); navigate('/dashboard'); }}
                className="w-full text-left px-3 py-2 text-xs text-slate-300"
              >
                Retour à l'Espace Bailleur
              </button>
              <button onClick={handleLogout} className="w-full text-left px-3 py-2 text-xs font-semibold text-brand-300">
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
