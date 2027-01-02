import React, { Suspense, lazy, useEffect, useState } from 'react';
import { MANDAH_ENABLED, APPLICATIONS_ENABLED } from './lib/features';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { GeoProvider } from './contexts/GeoContext';
import { trackPageView } from './lib/gtag';

// Layouts
import { PublicNavbar } from './components/layout/PublicNavbar';
import { PublicFooter } from './components/layout/PublicFooter';
import { OwnerLayout } from './components/layout/OwnerLayout';
import { SuperAdminLayout } from './components/layout/SuperAdminLayout';
import { ManagerLayout } from './components/layout/ManagerLayout';
import { CookieBanner } from './components/layout/CookieBanner';
import { VercelInsights } from './components/analytics/VercelInsights';
import { ManagerRequestsPage } from './pages/gestion/ManagerRequestsPage';

// Public Pages
import { HomePage } from './pages/public/HomePage';
import { PropertiesPage } from './pages/public/PropertiesPage';
import { PropertyDetailPage } from './pages/public/PropertyDetailPage';
import { AboutPage } from './pages/public/AboutPage';
import { ContactPage } from './pages/public/ContactPage';
import { PrivacyPage } from './pages/public/PrivacyPage';
import { TermsPage } from './pages/public/TermsPage';
import { NotFoundPage } from './pages/public/NotFoundPage';
import { LoginPage } from './pages/auth/LoginPage';
import { PilothSignupPage } from './pages/piloth/PilothSignupPage';
import { DialogHost } from './components/ui/DialogHost';
import { PilothLandingPage } from './pages/piloth/PilothLandingPage';
import { AgentSignupPage } from './pages/agent/AgentSignupPage';
import { AgentLayout } from './components/layout/AgentLayout';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';

// Dashboard Pages (chargées à la demande : le site public reste léger)

const DashboardOverviewPage = lazy(() => import('./pages/dashboard/DashboardOverviewPage').then((m) => ({ default: m.DashboardOverviewPage })));
const PilothPropertyCreatePage = lazy(() => import('./pages/dashboard/properties/PilothPropertyCreatePage').then((m) => ({ default: m.PilothPropertyCreatePage })));
const TenantAccountPage = lazy(() => import('./pages/tenant/TenantAccountPage').then((m) => ({ default: m.TenantAccountPage })));
const AgentDashboardPage = lazy(() => import('./pages/agent/AgentDashboardPage').then((m) => ({ default: m.AgentDashboardPage })));
const AgentSettingsPage = lazy(() => import('./pages/agent/AgentSettingsPage').then((m) => ({ default: m.AgentSettingsPage })));
const SuperAdminAgentsPage = lazy(() => import('./pages/superadmin/SuperAdminAgentsPage').then((m) => ({ default: m.SuperAdminAgentsPage })));
const PropertiesListPage = lazy(() => import('./pages/dashboard/properties/PropertiesListPage').then((m) => ({ default: m.PropertiesListPage })));
const PropertyFormPage = lazy(() => import('./pages/dashboard/properties/PropertyFormPage').then((m) => ({ default: m.PropertyFormPage })));
const TenantsListPage = lazy(() => import('./pages/dashboard/tenants/TenantsListPage').then((m) => ({ default: m.TenantsListPage })));
const TenantFormPage = lazy(() => import('./pages/dashboard/tenants/TenantFormPage').then((m) => ({ default: m.TenantFormPage })));
const ContractsListPage = lazy(() => import('./pages/dashboard/contracts/ContractsListPage').then((m) => ({ default: m.ContractsListPage })));
const ContractFormPage = lazy(() => import('./pages/dashboard/contracts/ContractFormPage').then((m) => ({ default: m.ContractFormPage })));
const PaymentsListPage = lazy(() => import('./pages/dashboard/payments/PaymentsListPage').then((m) => ({ default: m.PaymentsListPage })));
const PaymentFormPage = lazy(() => import('./pages/dashboard/payments/PaymentFormPage').then((m) => ({ default: m.PaymentFormPage })));
const ExpensesListPage = lazy(() => import('./pages/dashboard/expenses/ExpensesListPage').then((m) => ({ default: m.ExpensesListPage })));
const ExpenseFormPage = lazy(() => import('./pages/dashboard/expenses/ExpenseFormPage').then((m) => ({ default: m.ExpenseFormPage })));
const InspectionsPage = lazy(() => import('./pages/dashboard/operations/InspectionsPage').then((m) => ({ default: m.InspectionsPage })));
const InterventionsPage = lazy(() => import('./pages/dashboard/operations/InterventionsPage').then((m) => ({ default: m.InterventionsPage })));
const MetersPage = lazy(() => import('./pages/dashboard/operations/MetersPage').then((m) => ({ default: m.MetersPage })));
const ApplicationsPage = lazy(() => import('./pages/dashboard/operations/ApplicationsPage').then((m) => ({ default: m.ApplicationsPage })));
const RemindersPage = lazy(() => import('./pages/dashboard/operations/RemindersPage').then((m) => ({ default: m.RemindersPage })));
const ServicesDashboardPage = lazy(() => import('./pages/dashboard/operations/ServicesDashboardPage').then((m) => ({ default: m.ServicesDashboardPage })));
const ManagementRequestPage = lazy(() => import('./pages/public/ManagementRequestPage').then((m) => ({ default: m.ManagementRequestPage })));
const ServicesPage = lazy(() => import('./pages/public/ServicesPage').then((m) => ({ default: m.ServicesPage })));
const SuperAdminDocumentTypesPage = lazy(() => import('./pages/superadmin/SuperAdminDocumentTypesPage').then((m) => ({ default: m.SuperAdminDocumentTypesPage })));
const SuperAdminCommissionsPage = lazy(() => import('./pages/superadmin/SuperAdminCommissionsPage').then((m) => ({ default: m.SuperAdminCommissionsPage })));
const SuperAdminLeadsPage = lazy(() => import('./pages/superadmin/SuperAdminLeadsPage').then((m) => ({ default: m.SuperAdminLeadsPage })));
const SuperAdminGestionPage = lazy(() => import('./pages/superadmin/SuperAdminGestionPage').then((m) => ({ default: m.SuperAdminGestionPage })));
const SuperAdminGestionPropertyPage = lazy(() => import('./pages/superadmin/SuperAdminGestionPropertyPage').then((m) => ({ default: m.SuperAdminGestionPropertyPage })));
const SuperAdminManagersPage = lazy(() => import('./pages/superadmin/SuperAdminManagersPage').then((m) => ({ default: m.SuperAdminManagersPage })));
const ManagerTenantsPage = lazy(() => import('./pages/gestion/ManagerTenantsPage').then((m) => ({ default: m.ManagerTenantsPage })));
const NotificationsPage = lazy(() => import('./pages/gestion/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const SuperAdminIntegrationsPage = lazy(() => import('./pages/superadmin/SuperAdminIntegrationsPage').then((m) => ({ default: m.SuperAdminIntegrationsPage })));
const SuperAdminCommunicationsPage = lazy(() => import('./pages/superadmin/SuperAdminCommunicationsPage').then((m) => ({ default: m.SuperAdminCommunicationsPage })));
const SuperAdminDataPage = lazy(() => import('./pages/superadmin/SuperAdminDataPage').then((m) => ({ default: m.SuperAdminDataPage })));
const VisitsListPage = lazy(() => import('./pages/dashboard/visits/VisitsListPage').then((m) => ({ default: m.VisitsListPage })));
const InquiriesListPage = lazy(() => import('./pages/dashboard/inquiries/InquiriesListPage').then((m) => ({ default: m.InquiriesListPage })));
const FinancialReportsPage = lazy(() => import('./pages/dashboard/reports/FinancialReportsPage').then((m) => ({ default: m.FinancialReportsPage })));
const InvitationsPage = lazy(() => import('./pages/dashboard/invitations/InvitationsPage').then((m) => ({ default: m.InvitationsPage })));
const ReceiptsPage = lazy(() => import('./pages/dashboard/receipts/ReceiptsPage').then((m) => ({ default: m.ReceiptsPage })));
const InvitationPage = lazy(() => import('./pages/public/InvitationPage').then((m) => ({ default: m.InvitationPage })));
const TenantSpacePage = lazy(() => import('./pages/public/TenantSpacePage').then((m) => ({ default: m.TenantSpacePage })));
const ReferralPage = lazy(() => import('./pages/dashboard/referral/ReferralPage').then((m) => ({ default: m.ReferralPage })));
const ReferralInfoPage = lazy(() => import('./pages/public/ReferralInfoPage').then((m) => ({ default: m.ReferralInfoPage })));
const ReferralAdminPage = lazy(() => import('./pages/gestion/ReferralAdminPage').then((m) => ({ default: m.ReferralAdminPage })));
const ManagerSettingsPage = lazy(() => import('./pages/gestion/ManagerSettingsPage').then((m) => ({ default: m.ManagerSettingsPage })));
const PropertyDossierPage = lazy(() => import('./pages/dashboard/properties/PropertyDossierPage').then((m) => ({ default: m.PropertyDossierPage })));
const TenantDossierPage = lazy(() => import('./pages/dashboard/tenants/TenantDossierPage').then((m) => ({ default: m.TenantDossierPage })));
const SearchPage = lazy(() => import('./pages/dashboard/search/SearchPage').then((m) => ({ default: m.SearchPage })));
const DelegationsPage = lazy(() => import('./pages/dashboard/delegations/DelegationsPage').then((m) => ({ default: m.DelegationsPage })));
const AnnualReportsPage = lazy(() => import('./pages/dashboard/reports/AnnualReportsPage').then((m) => ({ default: m.AnnualReportsPage })));
const ReportViewPage = lazy(() => import('./pages/reports/ReportViewPage').then((m) => ({ default: m.ReportViewPage })));
const VerifyReportPage = lazy(() => import('./pages/reports/VerifyReportPage').then((m) => ({ default: m.VerifyReportPage })));
const SettingsPage = lazy(() => import('./pages/dashboard/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })));

// SuperAdmin Pages
const SuperAdminDashboardPage = lazy(() => import('./pages/superadmin/SuperAdminDashboardPage').then((m) => ({ default: m.SuperAdminDashboardPage })));
const SuperAdminAccountsPage = lazy(() => import('./pages/superadmin/SuperAdminAccountsPage').then((m) => ({ default: m.SuperAdminAccountsPage })));
const SuperAdminUsersPage = lazy(() => import('./pages/superadmin/SuperAdminUsersPage').then((m) => ({ default: m.SuperAdminUsersPage })));
const SuperAdminPropertiesPage = lazy(() => import('./pages/superadmin/SuperAdminPropertiesPage').then((m) => ({ default: m.SuperAdminPropertiesPage })));
const SuperAdminPaymentsPage = lazy(() => import('./pages/superadmin/SuperAdminPaymentsPage').then((m) => ({ default: m.SuperAdminPaymentsPage })));
const SuperAdminSettingsPage = lazy(() => import('./pages/superadmin/SuperAdminSettingsPage').then((m) => ({ default: m.SuperAdminSettingsPage })));
const SuperAdminAnalyticsPage = lazy(() => import('./pages/superadmin/SuperAdminAnalyticsPage').then((m) => ({ default: m.SuperAdminAnalyticsPage })));

// Envoie un événement page_view à Google Analytics à chaque changement de route
function AnalyticsRouteTracker() {
  const location = useLocation();
  useEffect(() => {
    trackPageView(location.pathname + location.search);
  }, [location.pathname, location.search]);
  return null;
}

// Remonte en haut à chaque nouvelle page, et gère les ancres (#verification...)
function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0, left: 0 });
  }, [pathname, hash]);
  return null;
}

function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-brand-600" />
      <span className="sr-only">Chargement…</span>
    </div>
  );
}

// Helper component for public page frame
function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <PublicNavbar />
      <main id="contenu" className="flex-1">{children}</main>
      <PublicFooter />
    </div>
  );
}

// Protected Route wrapper for Owner/Dashboard
function ProtectedOwnerRoute({ children }: { children: React.ReactNode }) {
  const { user, isSuperAdmin, isManager, isAgent, isTenant, loading, isSupabaseConfigured } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-xs text-slate-500 font-medium">Chargement de votre session...</div>
      </div>
    );
  }

  // Une fois Supabase connecté, l'espace propriétaire/agence exige une session valide.
  // Avant configuration (premier lancement local), on laisse passer pour permettre la démo.
  if (isSupabaseConfigured && !user) {
    return <Navigate to="/login" replace />;
  }

  // Le superadmin garde son propre espace dédié
  if (isSuperAdmin) {
    return <Navigate to="/superadmin/dashboard" replace />;
  }

  if (isAgent) return <Navigate to="/agent" replace />;
  if (isTenant) return <Navigate to="/locataire" replace />;

  // Le gestionnaire (équipe Daheemo Mandah) a son propre espace, distinct du superadmin.
  if (isManager) {
    const managerPath = location.pathname.replace(/^\/dashboard/, '/gestion');
    return <Navigate to={`${managerPath}${location.search}${location.hash}`} replace />;
  }

  return <OwnerLayout>{children}</OwnerLayout>;
}

// Espace locataire (compte créé via le lien d'invitation)
function ProtectedTenantRoute({ children }: { children: React.ReactNode }) {
  const { user, isTenant, loading, isSupabaseConfigured } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="text-xs text-slate-500 font-medium">Chargement de votre session...</div></div>;
  if (isSupabaseConfigured && !user) return <Navigate to="/login" replace />;
  if (isSupabaseConfigured && !isTenant) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

// Espace agent immobilier
function ProtectedAgentRoute({ children }: { children: React.ReactNode }) {
  const { user, isSuperAdmin, isAgent, loading, isSupabaseConfigured } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-xs text-slate-500 font-medium">Chargement de votre session...</div>
      </div>
    );
  }
  if (isSupabaseConfigured && !user) return <Navigate to="/login" replace />;
  if (isSuperAdmin) return <Navigate to="/superadmin/dashboard" replace />;
  if (isSupabaseConfigured && !isAgent) return <Navigate to="/dashboard" replace />;
  return <AgentLayout>{children}</AgentLayout>;
}

// Protected Route wrapper for Gestionnaire
function ProtectedManagerRoute({ children }: { children: React.ReactNode }) {
  const { user, isSuperAdmin, isManager, loading, isSupabaseConfigured } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-xs text-slate-500 font-medium">Chargement de votre session...</div>
      </div>
    );
  }
  if (isSupabaseConfigured && !user) return <Navigate to="/login" replace />;
  if (isSuperAdmin) return <Navigate to="/superadmin/gestion" replace />;
  if (isSupabaseConfigured && !isManager) return <Navigate to="/dashboard" replace />;

  return <ManagerLayout>{children}</ManagerLayout>;
}

// Protected Route wrapper for SuperAdmin
function ProtectedAdminRoute({ children }: { children: React.ReactNode }) {
  const { user, isSuperAdmin, isManager, loading, isSupabaseConfigured } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">
        <div className="text-xs text-slate-400 font-medium">Vérification des droits d'administration...</div>
      </div>
    );
  }

  if (isSupabaseConfigured && !user) {
    return <Navigate to="/login" replace />;
  }

  if (isSupabaseConfigured && !isSuperAdmin) {
    return <Navigate to={isManager ? '/gestion' : '/dashboard'} replace />;
  }

  return <SuperAdminLayout>{children}</SuperAdminLayout>;
}

import { ImpersonationBanner } from './components/superadmin/ImpersonationBanner';

export default function App() {
  return (
    <AuthProvider>
      <DialogHost />
      <ImpersonationBanner />
      <GeoProvider>
        <BrowserRouter>
          <AnalyticsRouteTracker />
          <ScrollManager />
          <Suspense fallback={<PageLoader />}>
          <Routes>
            {/* Public Portal */}
            <Route path="/" element={<PublicLayout><HomePage /></PublicLayout>} />
            <Route path="/parrainage" element={<PublicLayout><ReferralInfoPage /></PublicLayout>} />
            <Route path="/piloth" element={<PublicLayout><PilothLandingPage /></PublicLayout>} />
            <Route path="/services" element={<PublicLayout><ServicesPage /></PublicLayout>} />
            <Route path="/confier-mon-bien" element={MANDAH_ENABLED ? <PublicLayout><ManagementRequestPage /></PublicLayout> : <Navigate to="/piloth" replace />} />
            <Route path="/properties" element={<PublicLayout><PropertiesPage /></PublicLayout>} />
            <Route path="/properties/:id" element={<PublicLayout><PropertyDetailPage /></PublicLayout>} />
            <Route path="/about" element={<PublicLayout><AboutPage /></PublicLayout>} />
            <Route path="/pricing" element={<Navigate to="/services" replace />} />
            <Route path="/contact" element={<PublicLayout><ContactPage /></PublicLayout>} />
            <Route path="/politique-de-confidentialite" element={<PublicLayout><PrivacyPage /></PublicLayout>} />
            <Route path="/conditions-generales" element={<PublicLayout><TermsPage /></PublicLayout>} />

          {/* Locataires : liens personnels, sans compte */}
          <Route path="/invitation/:token" element={<InvitationPage />} />
          <Route path="/mes-quittances/:token" element={<TenantSpacePage />} />
          <Route path="/payer/:token" element={<TenantSpacePage />} />

          {/* Auth */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/auth/login" element={<LoginPage />} />
          <Route path="/register" element={<PilothSignupPage />} />
          <Route path="/devenir-agent" element={<AgentSignupPage />} />
          <Route path="/auth/register" element={<PilothSignupPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/auth/reset-password" element={<ResetPasswordPage />} />

          {/* Owner Dashboard Routes */}
          <Route path="/dashboard" element={<ProtectedOwnerRoute><DashboardOverviewPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/properties" element={<ProtectedOwnerRoute><PropertiesListPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/properties/new" element={<ProtectedOwnerRoute><PilothPropertyCreatePage /></ProtectedOwnerRoute>} />
          <Route path="/locataire" element={<ProtectedTenantRoute><TenantAccountPage /></ProtectedTenantRoute>} />
          <Route path="/agent" element={<ProtectedAgentRoute><AgentDashboardPage /></ProtectedAgentRoute>} />
          <Route path="/agent/parametres" element={<ProtectedAgentRoute><AgentSettingsPage /></ProtectedAgentRoute>} />
          <Route path="/agent/properties/create" element={<ProtectedAgentRoute><PropertyFormPage /></ProtectedAgentRoute>} />
          <Route path="/agent/properties/:id/edit" element={<ProtectedAgentRoute><PropertyFormPage /></ProtectedAgentRoute>} />
          <Route path="/superadmin/agents" element={<ProtectedAdminRoute><SuperAdminAgentsPage /></ProtectedAdminRoute>} />
          <Route path="/dashboard/properties/create" element={<Navigate to="/dashboard/properties/new" replace />} />
          <Route path="/dashboard/properties/:id" element={<ProtectedOwnerRoute><PropertyDossierPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/properties/:id/edit" element={<ProtectedOwnerRoute><PropertyFormPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/tenants" element={<ProtectedOwnerRoute><TenantsListPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/tenants/create" element={<ProtectedOwnerRoute><TenantFormPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/tenants/:id" element={<ProtectedOwnerRoute><TenantDossierPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/tenants/:id/edit" element={<ProtectedOwnerRoute><TenantFormPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/contracts" element={<ProtectedOwnerRoute><ContractsListPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/contracts/create" element={<ProtectedOwnerRoute><ContractFormPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/payments" element={<ProtectedOwnerRoute><PaymentsListPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/payments/create" element={<ProtectedOwnerRoute><PaymentFormPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/expenses" element={<ProtectedOwnerRoute><ExpensesListPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/expenses/create" element={<ProtectedOwnerRoute><ExpenseFormPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/inspections" element={<ProtectedOwnerRoute><InspectionsPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/interventions" element={<ProtectedOwnerRoute><InterventionsPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/meters" element={<ProtectedOwnerRoute><MetersPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/applications" element={APPLICATIONS_ENABLED ? <ProtectedOwnerRoute><ApplicationsPage /></ProtectedOwnerRoute> : <Navigate to="/dashboard" replace />} />
          <Route path="/dashboard/reminders" element={<ProtectedOwnerRoute><RemindersPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/services" element={MANDAH_ENABLED ? <ProtectedOwnerRoute><ServicesDashboardPage /></ProtectedOwnerRoute> : <Navigate to="/dashboard" replace />} />
          <Route path="/dashboard/visits" element={<ProtectedOwnerRoute><VisitsListPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/inquiries" element={APPLICATIONS_ENABLED ? <ProtectedOwnerRoute><InquiriesListPage /></ProtectedOwnerRoute> : <Navigate to="/dashboard" replace />} />
          <Route path="/dashboard/reports" element={<ProtectedOwnerRoute><FinancialReportsPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/invitations" element={<ProtectedOwnerRoute><InvitationsPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/receipts" element={<ProtectedOwnerRoute><ReceiptsPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/parrainage" element={<ProtectedOwnerRoute><ReferralPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/rapports" element={<ProtectedOwnerRoute><AnnualReportsPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/rapports/:id" element={<ProtectedOwnerRoute><ReportViewPage backTo="/dashboard/rapports" /></ProtectedOwnerRoute>} />
          <Route path="/locataire/rapports/:id" element={<ProtectedTenantRoute><ReportViewPage backTo="/locataire" /></ProtectedTenantRoute>} />
          <Route path="/verifier/:code" element={<VerifyReportPage />} />
          <Route path="/dashboard/recherche" element={<ProtectedOwnerRoute><SearchPage /></ProtectedOwnerRoute>} />
          <Route path="/dashboard/delegations" element={<ProtectedOwnerRoute><DelegationsPage /></ProtectedOwnerRoute>} />
          <Route path="/gestion/recherche" element={<ProtectedManagerRoute><SearchPage /></ProtectedManagerRoute>} />
          <Route path="/dashboard/settings" element={<ProtectedOwnerRoute><SettingsPage /></ProtectedOwnerRoute>} />

          {/* SuperAdmin Routes */}
          <Route path="/superadmin" element={<Navigate to="/superadmin/dashboard" replace />} />
          <Route path="/superadmin/dashboard" element={<ProtectedAdminRoute><SuperAdminDashboardPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/comptes" element={<ProtectedAdminRoute><SuperAdminAccountsPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/users" element={<ProtectedAdminRoute><SuperAdminUsersPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/properties" element={<ProtectedAdminRoute><SuperAdminPropertiesPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/payments" element={<ProtectedAdminRoute><SuperAdminPaymentsPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/documents" element={<ProtectedAdminRoute><SuperAdminDocumentTypesPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/parrainage" element={<ProtectedAdminRoute><ReferralAdminPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/commissions" element={<ProtectedAdminRoute><SuperAdminCommissionsPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/leads" element={<ProtectedAdminRoute><SuperAdminLeadsPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/gestion" element={<ProtectedAdminRoute><SuperAdminGestionPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/gestionnaires" element={<ProtectedAdminRoute><SuperAdminManagersPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/gestion/properties/create" element={<ProtectedAdminRoute><PropertyFormPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/gestion/:id" element={<ProtectedAdminRoute><SuperAdminGestionPropertyPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/gestion/:id/edit" element={<ProtectedAdminRoute><PropertyFormPage /></ProtectedAdminRoute>} />
          {/* Espace Gestionnaire */}
          <Route path="/gestion" element={<ProtectedManagerRoute><SuperAdminGestionPage mode="manager" /></ProtectedManagerRoute>} />
          <Route path="/gestion/properties" element={<ProtectedManagerRoute><PropertiesListPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/properties/:id" element={<ProtectedManagerRoute><PropertyDossierPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/properties/create" element={<ProtectedManagerRoute><PropertyFormPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/properties/:id/edit" element={<ProtectedManagerRoute><PropertyFormPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/tenants" element={<ProtectedManagerRoute><TenantsListPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/tenants/create" element={<ProtectedManagerRoute><TenantFormPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/tenants/:id" element={<ProtectedManagerRoute><TenantDossierPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/tenants/:id/edit" element={<ProtectedManagerRoute><TenantFormPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/contracts" element={<ProtectedManagerRoute><ContractsListPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/contracts/create" element={<ProtectedManagerRoute><ContractFormPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/payments" element={<ProtectedManagerRoute><PaymentsListPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/payments/create" element={<ProtectedManagerRoute><PaymentFormPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/expenses" element={<ProtectedManagerRoute><ExpensesListPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/expenses/create" element={<ProtectedManagerRoute><ExpenseFormPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/inspections" element={<ProtectedManagerRoute><InspectionsPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/interventions" element={<ProtectedManagerRoute><InterventionsPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/meters" element={<ProtectedManagerRoute><MetersPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/applications" element={APPLICATIONS_ENABLED ? <ProtectedManagerRoute><ApplicationsPage /></ProtectedManagerRoute> : <Navigate to="/gestion" replace />} />
          <Route path="/gestion/reminders" element={<ProtectedManagerRoute><RemindersPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/visits" element={<ProtectedManagerRoute><VisitsListPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/inquiries" element={APPLICATIONS_ENABLED ? <ProtectedManagerRoute><InquiriesListPage /></ProtectedManagerRoute> : <Navigate to="/gestion" replace />} />
          <Route path="/gestion/reports" element={<ProtectedManagerRoute><FinancialReportsPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/invitations" element={<ProtectedManagerRoute><InvitationsPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/receipts" element={<ProtectedManagerRoute><ReceiptsPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/requests" element={<ProtectedManagerRoute><ManagerRequestsPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/owners" element={<ProtectedManagerRoute><SuperAdminUsersPage managerMode /></ProtectedManagerRoute>} />
          <Route path="/gestion/documents" element={<ProtectedManagerRoute><SuperAdminDocumentTypesPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/parrainage" element={<ProtectedManagerRoute><ReferralAdminPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/parametres" element={<ProtectedManagerRoute><ManagerSettingsPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/notifications" element={<ProtectedManagerRoute><NotificationsPage /></ProtectedManagerRoute>} />
          <Route path="/gestion/:id" element={<ProtectedManagerRoute><SuperAdminGestionPropertyPage mode="manager" /></ProtectedManagerRoute>} />
          <Route path="/gestion/:id/edit" element={<ProtectedManagerRoute><PropertyFormPage /></ProtectedManagerRoute>} />
          <Route path="/superadmin/analytics" element={<ProtectedAdminRoute><SuperAdminAnalyticsPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/integrations" element={<ProtectedAdminRoute><SuperAdminIntegrationsPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/communications" element={<ProtectedAdminRoute><SuperAdminCommunicationsPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/data" element={<ProtectedAdminRoute><SuperAdminDataPage /></ProtectedAdminRoute>} />
          <Route path="/superadmin/settings" element={<ProtectedAdminRoute><SuperAdminSettingsPage /></ProtectedAdminRoute>} />

          {/* Page 404 personnalisée */}
          <Route path="*" element={<PublicLayout><NotFoundPage /></PublicLayout>} />
        </Routes>
          </Suspense>
          <CookieBanner />
          <VercelInsights />
      </BrowserRouter>
      </GeoProvider>
    </AuthProvider>
  );
}
