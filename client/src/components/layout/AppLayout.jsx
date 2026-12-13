import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  FolderGit2,
  GitCompare,
  LayoutDashboard,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Rocket,
  Search,
  Server,
  Settings,
  Sun,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { DeployDiffLogo } from '@/components/ui/DeployDiffLogo';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';
import { dashboardApi, healthApi } from '@/services/api';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/repositories', label: 'Repositories', icon: FolderGit2 },
  { to: '/services', label: 'Services & Topology', icon: Server },
  { to: '/deployments', label: 'Deployments', icon: Rocket },
  { to: '/compare', label: 'Failure Diffs', icon: GitCompare },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES = {
  '/': 'Production Overview',
  '/repositories': 'Repositories',
  '/services': 'Services & Topology',
  '/deployments': 'Deployments',
  '/compare': 'Failure Diffs',
  '/reports': 'Analysis Reports',
  '/settings': 'Settings',
};

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: stats } = useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: dashboardApi.stats,
    retry: 1,
  });

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: healthApi.check,
    retry: 1,
  });

  const pageTitle =
    ROUTE_TITLES[location.pathname] ||
    location.pathname
      .split('/')
      .filter(Boolean)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(' / ');

  const failedCount = stats?.failedDeployments ?? 0;

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const q = quickSearch.trim();
    navigate(q ? `/deployments?search=${encodeURIComponent(q)}` : '/deployments');
  };

  const handleRefreshAll = () => {
    queryClient.invalidateQueries();
  };

  return (
    <div className="flex min-h-screen bg-bg-base text-text-primary">
      <aside
        className={cn(
          'flex shrink-0 flex-col justify-between border-r border-border-subtle bg-bg-crust transition-all duration-150',
          collapsed ? 'w-16' : 'w-56'
        )}
      >
        <div className="flex flex-col gap-5 p-3">
          <div className="flex items-center justify-between px-1 py-1">
            <Link
              to="/"
              className={cn(
                'flex items-center gap-2 font-semibold tracking-tight text-text-primary',
                collapsed && 'mx-auto'
              )}
            >
              <DeployDiffLogo className="h-7 w-7 shrink-0" />
              {!collapsed && (
                <span className="font-display text-lg font-semibold tracking-tight">
                  DeployDiff
                </span>
              )}
            </Link>

            {!collapsed && (
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] text-text-muted">v0.1</span>
                <button
                  type="button"
                  onClick={() => setCollapsed(true)}
                  title="Collapse sidebar"
                  className="rounded p-1 text-text-muted hover:bg-bg-surface hover:text-text-primary"
                >
                  <PanelLeftClose className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {collapsed && (
            <div className="flex justify-center border-b border-border-subtle pb-2">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                title="Expand sidebar"
                className="rounded p-1.5 text-text-muted hover:bg-bg-surface hover:text-text-primary"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </button>
            </div>
          )}

          <nav aria-label="Main navigation" className="flex flex-col gap-1">
            {NAV_ITEMS.map(({ to, label, icon, end }) => {
              const NavIcon = icon;
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  title={collapsed ? label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2.5 rounded px-2.5 py-2 text-[13px] font-medium transition-colors',
                      isActive
                        ? 'border border-border-subtle bg-bg-surface text-accent'
                        : 'border border-transparent text-text-secondary hover:bg-bg-mantle hover:text-text-primary',
                      collapsed && 'justify-center px-2'
                    )
                  }
                >
                  <NavIcon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{label}</span>}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <div className="p-3">
          {!collapsed ? (
            <div className="flex flex-col gap-2 rounded-md border border-border-subtle bg-bg-mantle p-2.5 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Database</span>
                <span className="font-mono text-text-primary">
                  {health?.database || 'checking'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Repositories</span>
                <span className="font-mono text-text-primary">
                  {stats?.totalRepositories ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-border-subtle pt-1.5">
                <span className="text-text-muted">Status</span>
                {failedCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-status-danger">
                    <span className="h-2 w-2 rounded-full bg-status-danger" />
                    {failedCount} Failed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-status-success">
                    <span className="h-2 w-2 rounded-full bg-status-success" />
                    Healthy
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex justify-center">
              <span
                title={failedCount > 0 ? `${failedCount} Failed` : 'Healthy'}
                className={cn(
                  'h-2.5 w-2.5 rounded-full',
                  failedCount > 0 ? 'bg-status-danger' : 'bg-status-success'
                )}
              />
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 flex-wrap items-center justify-between gap-3 border-b border-border-subtle bg-bg-crust px-6">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-xl font-semibold tracking-tight text-text-primary">
              {pageTitle}
            </h1>
            {failedCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded border border-status-danger/30 bg-status-danger/10 px-2 py-0.5 text-[11px] font-medium text-status-danger">
                <span className="h-1.5 w-1.5 rounded-full bg-status-danger" />
                {failedCount} Failed {failedCount === 1 ? 'Deploy' : 'Deploys'}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded border border-status-success/30 bg-status-success/10 px-2 py-0.5 text-[11px] font-medium text-status-success">
                <span className="h-1.5 w-1.5 rounded-full bg-status-success" />
                Healthy
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <form onSubmit={handleQuickSearch} className="relative hidden w-64 sm:block">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-muted" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search deploys, SHAs..."
                aria-label="Search deployments or commit SHAs"
                className="w-full rounded border border-border-subtle bg-bg-mantle py-1.5 pl-8 pr-3 text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
              />
            </form>

            <button
              type="button"
              onClick={handleRefreshAll}
              title="Refresh data"
              aria-label="Refresh telemetry"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-border-subtle bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-8 items-center gap-1.5 rounded border border-border-subtle bg-bg-surface px-2.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Dark</span>
                </>
              )}
            </button>

            <Link
              to="/deployments"
              className="inline-flex h-8 items-center gap-1.5 rounded bg-accent-container px-3 text-xs font-medium text-white hover:bg-accent hover:text-bg-crust transition-colors"
            >
              <GitCompare className="h-3.5 w-3.5" />
              <span>Inspect Deployments</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
