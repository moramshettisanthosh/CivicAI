import { useCallback, useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LandingPage } from './pages/LandingPage';
import { CitizenLoginPage, CitizenRegisterPage } from './pages/CitizenAuthPages';
import { AuthorityLoginPage } from './pages/AuthorityLoginPage';
import { CitizenDashboardPage } from './pages/CitizenDashboardPage';
import { SubmitComplaintPage, type ComplaintDraftPrefill } from './pages/SubmitComplaintPage';
import { MyComplaintsPage } from './pages/MyComplaintsPage';
import { ComplaintDetailPage } from './pages/ComplaintDetailPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { AuthorityDashboardPage } from './pages/AuthorityDashboardPage';
import { ComplaintManagementPage } from './pages/ComplaintManagementPage';
import { DepartmentsPage } from './pages/DepartmentsPage';
import { DuplicateReviewPage } from './pages/DuplicateReviewPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { AboutCivicAiPage } from './pages/AboutCivicAiPage';
import type { AppRoute } from './types/civic';

function parseRoute(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { page: 'landing' };
  if (clean === '/register') return { page: 'register' };
  if (clean === '/login') return { page: 'login' };
  if (clean === '/dashboard') return { page: 'dashboard' };
  if (clean === '/submit') return { page: 'submit' };
  if (clean === '/complaints') return { page: 'complaints' };
  if (clean === '/notifications') return { page: 'notifications' };
  if (clean === '/profile') return { page: 'profile' };
  if (clean.startsWith('/complaints/')) {
    const id = clean.slice('/complaints/'.length);
    if (id) return { page: 'complaint-detail', id: decodeURIComponent(id) };
  }
  if (clean === '/authority/login') return { page: 'authority-login' };
  if (clean === '/authority') return { page: 'authority' };
  if (clean === '/authority/manage') return { page: 'authority-manage' };
  if (clean === '/authority/departments') return { page: 'authority-departments' };
  if (clean === '/authority/duplicates') return { page: 'authority-duplicates' };
  if (clean === '/authority/audit') return { page: 'authority-audit' };
  if (clean === '/assistant') return { page: 'assistant' };
  if (clean === '/about') return { page: 'about' };
  return { page: 'landing' };
}

function CivicRouter() {
  const { user, authReady, isAdmin } = useAuth();
  const [route, setRoute] = useState<AppRoute>(() => parseRoute(window.location.pathname));
  const [draftPrefill, setDraftPrefill] = useState<ComplaintDraftPrefill | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const navigate = useCallback((path: string) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setRoute(parseRoute(path));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname));
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('popstate', onPop);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('gmp-quota-exceeded', onQuota);
    };
  }, []);

  const renderPage = () => {
    const needsCitizenAuth =
      route.page === 'dashboard' ||
      route.page === 'submit' ||
      route.page === 'complaints' ||
      route.page === 'complaint-detail' ||
      route.page === 'notifications' ||
      route.page === 'profile';
    const needsAuthorityAuth =
      route.page === 'authority' ||
      route.page === 'authority-manage' ||
      route.page === 'authority-departments' ||
      route.page === 'authority-duplicates' ||
      route.page === 'authority-audit';

    if ((needsCitizenAuth || needsAuthorityAuth) && !authReady) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-blue-700" aria-hidden="true" />
          <span>Checking session...</span>
        </div>
      );
    }

    if (needsCitizenAuth && !user) {
      return <CitizenLoginPage onNavigate={navigate} />;
    }

    if (needsAuthorityAuth && (!user || !isAdmin)) {
      return <AuthorityLoginPage onNavigate={navigate} />;
    }

    switch (route.page) {
      case 'landing':
        return <LandingPage onNavigate={navigate} />;
      case 'register':
        return <CitizenRegisterPage onNavigate={navigate} />;
      case 'login':
        return <CitizenLoginPage onNavigate={navigate} />;
      case 'authority-login':
        return <AuthorityLoginPage onNavigate={navigate} />;
      case 'dashboard':
        return <CitizenDashboardPage onNavigate={navigate} />;
      case 'submit':
        return (
          <SubmitComplaintPage
            onNavigate={navigate}
            prefill={draftPrefill}
            onConsumePrefill={() => setDraftPrefill(null)}
          />
        );
      case 'complaints':
        return <MyComplaintsPage onNavigate={navigate} />;
      case 'complaint-detail':
        return <ComplaintDetailPage complaintId={route.id} onNavigate={navigate} />;
      case 'notifications':
        return <NotificationsPage onNavigate={navigate} />;
      case 'profile':
        return <ProfilePage onNavigate={navigate} />;
      case 'authority':
        return <AuthorityDashboardPage onNavigate={navigate} />;
      case 'authority-manage':
        return <ComplaintManagementPage onNavigate={navigate} />;
      case 'authority-departments':
        return <DepartmentsPage onNavigate={navigate} />;
      case 'authority-duplicates':
        return <DuplicateReviewPage onNavigate={navigate} />;
      case 'authority-audit':
        return <AuditLogsPage onNavigate={navigate} />;
      case 'assistant':
        return (
          <AiAssistantPage
            onNavigate={navigate}
            onApplyDraft={(draft) => setDraftPrefill(draft)}
          />
        );
      case 'about':
        return <AboutCivicAiPage onNavigate={navigate} />;
    }
  };

  return (
    <>
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 flex items-center justify-center gap-3">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
          <button
            type="button"
            onClick={() => setMapsQuotaExceeded(false)}
            className="text-amber-900 hover:text-amber-950 p-1 cursor-pointer"
            aria-label="Dismiss maps quota warning"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {renderPage()}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CivicRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
