import { useState, type ReactNode } from 'react';
import {
  BarChart3,
  Bell,
  Bot,
  Building2,
  ClipboardList,
  CopyCheck,
  FilePlus2,
  History,
  Home,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppRoute } from '../types/civic';

interface WorkspaceShellProps {
  route: AppRoute;
  onNavigate: (path: string) => void;
  title: string;
  breadcrumb: string;
  actionButton?: ReactNode;
  children: ReactNode;
}

interface NavItem {
  label: string;
  path: string;
  active: boolean;
  icon: typeof LayoutDashboard;
  count?: number;
}

export function WorkspaceShell({
  route,
  onNavigate,
  title,
  breadcrumb,
  actionButton,
  children,
}: WorkspaceShellProps) {
  const { user, profile, isAdmin, unreadNotifications, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const citizenNav: NavItem[] = [
    { label: 'Citizen Dashboard', path: '/dashboard', active: route.page === 'dashboard', icon: LayoutDashboard },
    { label: 'Submit Complaint', path: '/submit', active: route.page === 'submit', icon: FilePlus2 },
    {
      label: 'My Complaints',
      path: '/complaints',
      active: route.page === 'complaints' || route.page === 'complaint-detail',
      icon: ClipboardList,
    },
    {
      label: 'Notifications',
      path: '/notifications',
      active: route.page === 'notifications',
      icon: Bell,
      count: unreadNotifications > 0 ? unreadNotifications : undefined,
    },
    { label: 'AI Assistant', path: '/assistant', active: route.page === 'assistant', icon: Bot },
    { label: 'My Profile', path: '/profile', active: route.page === 'profile', icon: UserCircle },
  ];

  const authorityNav: NavItem[] = [
    { label: 'Authority Dashboard', path: '/authority', active: route.page === 'authority', icon: BarChart3 },
    { label: 'Manage Complaints', path: '/authority/manage', active: route.page === 'authority-manage', icon: ShieldCheck },
    { label: 'Departments & Officers', path: '/authority/departments', active: route.page === 'authority-departments', icon: Users },
    { label: 'Duplicate Review', path: '/authority/duplicates', active: route.page === 'authority-duplicates', icon: CopyCheck },
    { label: 'Audit Logs', path: '/authority/audit', active: route.page === 'authority-audit', icon: History },
  ];

  const generalNav: NavItem[] = [
    { label: 'Public Home', path: '/', active: route.page === 'landing', icon: Home },
    { label: 'About CivicAI', path: '/about', active: route.page === 'about', icon: Info },
  ];

  const handleNav = (path: string) => {
    setMobileOpen(false);
    onNavigate(path);
  };

  const renderNavSection = (heading: string, items: NavItem[]) => (
    <div className="mb-5">
      <p className="px-3 mb-2 text-[11px] font-semibold text-slate-400 tracking-wide">
        {heading}
      </p>
      <ul className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.path}>
              <button
                type="button"
                onClick={() => handleNav(item.path)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  item.active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className="text-[11px] font-mono font-semibold text-blue-700 tabular-nums">
                    {item.count}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleNav('/')}
          className="flex items-center gap-2 font-semibold text-slate-900 text-lg tracking-tight whitespace-nowrap cursor-pointer"
        >
          <Building2 className="w-5 h-5 text-blue-700 shrink-0" aria-hidden="true" />
          <span>CivicAI</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Workspace navigation">
        {renderNavSection('Citizen Portal', citizenNav)}
        {isAdmin
          ? renderNavSection('Authority Console', authorityNav)
          : renderNavSection('Administration', [
              {
                label: 'Authority Login',
                path: '/authority/login',
                active: route.page === 'authority-login',
                icon: ShieldCheck,
              },
            ])}
        {renderNavSection('Platform', generalNav)}
      </nav>

      <div className="p-4 border-t border-slate-200 shrink-0">
        {user ? (
          <div className="space-y-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {profile?.displayName || user.displayName || 'Citizen'}
              </p>
              <p className="text-xs text-slate-500 truncate">{user.email}</p>
              <p className="text-[11px] font-medium text-emerald-700 mt-0.5">
                {isAdmin ? 'Authority Administrator' : 'Citizen Account'}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await signOut();
                handleNav('/');
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Sign out
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleNav('/login')}
            className="w-full px-3 py-2 text-xs font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
          >
            Sign in to CivicAI
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500 truncate">{breadcrumb}</p>
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate leading-tight">
                {title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">{actionButton}</div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
