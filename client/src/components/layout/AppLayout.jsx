import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Activity,
  ChevronRight,
  FileText,
  FolderGit2,
  GitCompare,
  LayoutDashboard,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Settings,
  Sun,
} from 'lucide-react';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/repositories', label: 'Repositories', icon: FolderGit2 },
  { to: '/deployments', label: 'Deployments', icon: Rocket },
  { to: '/compare', label: 'Compare', icon: GitCompare },
  { to: '/reports', label: 'Reports', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const ROUTE_TITLES = {
  '/': 'Overview',
  '/repositories': 'Repositories',
  '/deployments': 'Deployments',
  '/compare': 'Compare',
  '/reports': 'Reports',
  '/settings': 'Settings',
};

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  const currentLabel =
    ROUTE_TITLES[location.pathname] ||
    location.pathname
      .split('/')
      .filter(Boolean)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
      .join(' / ');

  return (
    <div className="flex min-h-screen bg-bg-base text-text-primary">
      <aside
        className={cn(
          'flex flex-col border-r border-border-subtle bg-bg-mantle transition-all duration-150',
          collapsed ? 'w-16' : 'w-60'
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-border-subtle px-3">
          <Link
            to="/"
            className={cn(
              'flex items-center gap-2.5 font-semibold tracking-tight text-text-primary',
              collapsed && 'mx-auto'
            )}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border-strong bg-bg-surface text-accent">
              <Activity className="h-4 w-4" />
            </span>
            {!collapsed && (
              <span className="text-sm font-semibold">DeployDiff</span>
            )}
          </Link>

          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              title="Collapse sidebar"
              className="rounded p-1 text-text-muted hover:bg-bg-surface hover:text-text-primary"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center border-b border-border-subtle py-2">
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

        <nav className="flex-1 space-y-1 p-2">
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
                    'flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-bg-surface text-accent border border-border-subtle'
                      : 'text-text-secondary hover:bg-bg-surface/60 hover:text-text-primary border border-transparent',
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

        <div className="border-t border-border-subtle p-3">
          {!collapsed ? (
            <p className="text-xs text-text-muted leading-relaxed">
              Understand what changed. Investigate what broke.
            </p>
          ) : (
            <div className="flex justify-center text-[10px] font-mono text-text-muted">
              v0.1
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b border-border-subtle bg-bg-mantle/60 px-6">
          <div className="flex items-center gap-2 text-sm">
            <Link
              to="/"
              className="text-text-muted hover:text-text-primary transition-colors"
            >
              DeployDiff
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-text-muted" />
            <span className="font-medium text-text-primary">{currentLabel}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-surface px-2.5 py-1.5 text-xs font-medium text-text-secondary hover:border-border-strong hover:text-text-primary transition-colors"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
