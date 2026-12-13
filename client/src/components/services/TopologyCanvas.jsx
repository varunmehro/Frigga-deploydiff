import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Database,
  FolderGit2,
  GitBranch,
  Maximize2,
  Minus,
  Plus,
  Server,
  ShieldAlert,
  Webhook,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/Card';
import {
  comparisonsApi,
  deploymentsApi,
  healthApi,
  repositoriesApi,
} from '@/services/api';

function getServiceState(status) {
  if (status === 'successful') {
    return { label: 'Active', key: 'active', badge: 'success', dot: 'bg-status-success' };
  }
  if (status === 'failed') {
    return { label: 'Failed', key: 'failed', badge: 'danger', dot: 'bg-status-danger' };
  }
  if (status === 'pending') {
    return { label: 'Pending', key: 'pending', badge: 'warning', dot: 'bg-status-warning' };
  }
  return { label: 'Inactive', key: 'inactive', badge: 'default', dot: 'bg-text-muted' };
}

export function TopologyCanvas({ compact = false, repositoryId = '' }) {
  const [zoom, setZoom] = useState(100);
  const [envFilter, setEnvFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: healthApi.check,
  });

  const { data: allRepositories = [] } = useQuery({
    queryKey: ['repositories'],
    queryFn: repositoriesApi.list,
  });

  const repositories = useMemo(() => {
    if (!repositoryId) return allRepositories;
    return allRepositories.filter((r) => r._id === repositoryId);
  }, [allRepositories, repositoryId]);

  const { data: deployments = [] } = useQuery({
    queryKey: ['deployments', repositoryId],
    queryFn: () => deploymentsApi.list(repositoryId ? { repositoryId } : {}),
  });

  const { data: comparisons = [] } = useQuery({
    queryKey: ['comparisons', repositoryId],
    queryFn: () => comparisonsApi.list(repositoryId ? { repositoryId } : {}),
  });

  const filteredDeployments = useMemo(() => {
    if (envFilter === 'all') return deployments;
    return deployments.filter((d) => d.environment === envFilter);
  }, [deployments, envFilter]);

  const latestFailed = useMemo(
    () => filteredDeployments.find((d) => d.status === 'failed') || null,
    [filteredDeployments]
  );

  const envCounts = useMemo(() => {
    const counts = { production: 0, staging: 0, development: 0 };
    for (const d of deployments) {
      if (d.environment in counts) counts[d.environment] += 1;
    }
    return counts;
  }, [deployments]);

  const triggeredRuleSummary = useMemo(() => {
    const map = new Map();
    for (const cmp of comparisons) {
      for (const rule of cmp.riskReasons || []) {
        const existing = map.get(rule.ruleId) || {
          ruleId: rule.ruleId,
          title: rule.title,
          points: rule.points,
          count: 0,
        };
        existing.count += 1;
        map.set(rule.ruleId, existing);
      }
    }
    return [...map.values()].slice(0, 4);
  }, [comparisons]);

  const serviceStats = useMemo(() => {
    const counts = { active: 0, failed: 0, pending: 0, inactive: 0 };
    for (const repo of repositories) {
      const state = getServiceState(repo.latestDeploymentStatus);
      counts[state.key] += 1;
    }
    return counts;
  }, [repositories]);

  const filteredRepositories = useMemo(() => {
    if (statusFilter === 'all') return repositories;
    return repositories.filter(
      (repo) => getServiceState(repo.latestDeploymentStatus).key === statusFilter
    );
  }, [repositories, statusFilter]);

  const totalNodes =
    2 + filteredRepositories.length + 4 + Math.max(1, triggeredRuleSummary.length);

  return (
    <div
      className={`flex flex-col justify-between gap-6 rounded border border-border-subtle topology-grid p-5 ${
        compact ? 'min-h-[420px]' : 'min-h-[calc(100vh-7rem)]'
      }`}
    >
      {/* Top Canvas Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 rounded border border-border-subtle bg-bg-mantle px-3 py-1.5 text-xs">
          <span className="font-mono font-medium text-text-primary">Services:</span>
          <Badge variant="success">{serviceStats.active} Active</Badge>
          <Badge variant="danger">{serviceStats.failed} Failed</Badge>
          <Badge variant="default">{serviceStats.inactive} Inactive</Badge>
          {latestFailed && (
            <span className="text-text-secondary">
              · Latest failure: {latestFailed.repositoryId?.fullName} ({latestFailed.version})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter services by active status"
            className="rounded border border-border-subtle bg-bg-mantle px-2.5 py-1 text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="failed">Failed Only</option>
            <option value="pending">Pending Only</option>
            <option value="inactive">Inactive Only</option>
          </select>

          <select
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value)}
            className="rounded border border-border-subtle bg-bg-mantle px-2.5 py-1 text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="all">All Environments</option>
            <option value="production">Production</option>
            <option value="staging">Staging</option>
            <option value="development">Development</option>
          </select>

          <div className="flex items-center gap-1 rounded border border-border-subtle bg-bg-mantle px-2 py-1">
            <button
              type="button"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(80, z - 10))}
              className="px-1 text-text-secondary hover:text-text-primary"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="px-1 font-mono text-[11px] tabular-nums text-text-primary">
              {zoom}%
            </span>
            <button
              type="button"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(120, z + 10))}
              className="px-1 text-text-secondary hover:text-text-primary"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label="Reset zoom"
              onClick={() => setZoom(100)}
              className="border-l border-border-subtle pl-2 text-text-secondary hover:text-text-primary"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Topology Columns */}
      {repositories.length === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No service repositories connected"
          description="Import a public GitHub repository to visualize its deployment topology, environments, and risk domains."
          action={
            <Link
              to="/repositories"
              className="inline-flex items-center gap-1.5 rounded bg-accent-container px-3.5 py-2 text-xs font-medium text-white hover:bg-accent hover:text-bg-crust"
            >
              Import Repository
            </Link>
          }
        />
      ) : (
        <div
          style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top left' }}
          className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12"
        >
          {/* Column 1: Entry / GitHub Upstream (3 cols) */}
          <div className="flex items-center gap-2 lg:col-span-3 lg:pt-12">
            <div className="flex flex-1 flex-col items-center gap-1 rounded border border-border-subtle bg-bg-mantle p-3 text-center">
              <Webhook className="h-5 w-5 text-accent" />
              <span className="text-xs font-medium text-text-primary">GitHub REST</span>
              <Badge variant="success">Active</Badge>
              <span className="font-mono text-[10px] text-text-muted">
                {health?.githubTokenConfigured ? 'Token Auth' : 'Public API'}
              </span>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-text-muted" />
            <div className="flex flex-1 flex-col items-center gap-1 rounded border border-border-subtle bg-bg-mantle p-3 text-center">
              <Server className="h-5 w-5 text-status-info" />
              <span className="text-xs font-medium text-text-primary">DeployDiff</span>
              <Badge variant="success">Active</Badge>
              <span className="font-mono text-[10px] text-text-muted">
                {filteredDeployments.length} deploys
              </span>
            </div>
          </div>

          {/* Column 2: Connected Repositories (3 cols) */}
          <div className="flex flex-col gap-2.5 rounded-md border border-dashed border-border-strong bg-bg-crust/80 p-3.5 lg:col-span-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium uppercase text-text-muted">
                Repositories
              </span>
              <span className="font-mono text-text-muted">
                {filteredRepositories.length} shown
              </span>
            </div>

            {filteredRepositories.length === 0 ? (
              <div className="rounded border border-border-subtle bg-bg-mantle px-3 py-4 text-center text-xs text-text-muted">
                No repositories match the selected status filter.
              </div>
            ) : (
              filteredRepositories.map((repo) => {
                const state = getServiceState(repo.latestDeploymentStatus);
                return (
                  <Link
                    key={repo._id}
                    to="/deployments"
                    className={`flex items-center justify-between gap-2 rounded border px-3 py-2 transition-colors ${
                      state.key === 'failed'
                        ? 'border-status-danger/50 bg-status-danger/10 hover:bg-bg-surface'
                        : 'border-border-subtle bg-bg-mantle hover:bg-bg-surface'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <GitBranch className="h-4 w-4 shrink-0 text-accent" />
                      <div className="min-w-0">
                        <span className="block truncate text-xs font-medium text-text-primary">
                          {repo.fullName}
                        </span>
                        <span className="font-mono text-[11px] text-text-muted">
                          {repo.language || 'Unknown'} · {repo.deploymentCount ?? 0} deploys
                        </span>
                      </div>
                    </div>
                    <Badge variant={state.badge}>
                      <span className={`h-1.5 w-1.5 rounded-full ${state.dot}`} />
                      {state.label}
                    </Badge>
                  </Link>
                );
              })
            )}
          </div>

          {/* Column 3: Data & Environments Layer (3 cols) */}
          <div className="flex flex-col gap-2.5 rounded-md border border-dashed border-border-strong bg-bg-crust/80 p-3.5 lg:col-span-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium uppercase text-text-muted">
                Environments & DB
              </span>
              <span className="font-mono text-text-muted">4 nodes</span>
            </div>

            <div className="flex items-center justify-between rounded border border-border-subtle bg-bg-mantle px-3 py-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-status-info" />
                <div>
                  <span className="block text-xs font-medium text-text-primary">
                    MongoDB Store
                  </span>
                  <span className="font-mono text-[11px] text-text-muted">
                    {health?.database || 'connected'}
                  </span>
                </div>
              </div>
              <span
                className={`h-2 w-2 rounded-full ${
                  health?.database === 'connected'
                    ? 'bg-status-success'
                    : 'bg-status-danger'
                }`}
              />
            </div>

            {(['production', 'staging', 'development']).map((envName) => (
              <div
                key={envName}
                className="flex items-center justify-between rounded border border-border-subtle bg-bg-mantle px-3 py-2"
              >
                <div>
                  <span className="block text-xs font-medium capitalize text-text-primary">
                    {envName}
                  </span>
                  <span className="font-mono text-[11px] text-text-muted">
                    {envCounts[envName]} deployment(s)
                  </span>
                </div>
                <Badge variant={envName === 'production' ? 'accent' : 'default'}>
                  {envCounts[envName]}
                </Badge>
              </div>
            ))}
          </div>

          {/* Column 4: Risk Domains Detected (3 cols) */}
          <div className="flex flex-col gap-2.5 rounded-md border border-dashed border-border-strong bg-bg-crust/80 p-3.5 lg:col-span-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium uppercase text-text-muted">
                Risk Domains
              </span>
              <span className="font-mono text-text-muted">
                {comparisons.length} reports
              </span>
            </div>

            {triggeredRuleSummary.length > 0 ? (
              triggeredRuleSummary.map((rule) => (
                <Link
                  key={rule.ruleId}
                  to="/reports"
                  className="flex items-center justify-between gap-2 rounded border border-status-warning/30 bg-bg-mantle px-3 py-2 hover:bg-bg-surface"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-status-warning" />
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-medium text-text-primary">
                        {rule.title}
                      </span>
                      <span className="font-mono text-[11px] text-text-muted">
                        +{rule.points} pts · {rule.count}x triggered
                      </span>
                    </div>
                  </div>
                  <span className="h-2 w-2 shrink-0 rounded-full bg-status-warning" />
                </Link>
              ))
            ) : (
              <div className="rounded border border-border-subtle bg-bg-mantle px-3 py-4 text-center text-xs text-text-muted">
                Save a comparison report to map triggered risk domains here.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Legend + Minimap */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 rounded border border-border-subtle bg-bg-mantle px-4 py-2 text-xs">
          <span className="text-[11px] font-medium uppercase text-text-muted">
            Legend
          </span>
          <span className="inline-flex items-center gap-1.5 text-text-secondary">
            <span className="h-2 w-2 rounded-full bg-status-success" />
            Active
          </span>
          <span className="inline-flex items-center gap-1.5 text-text-secondary">
            <span className="h-2 w-2 rounded-full bg-status-warning" />
            Pending
          </span>
          <span className="inline-flex items-center gap-1.5 text-text-secondary">
            <span className="h-2 w-2 rounded-full bg-status-danger" />
            Failed
          </span>
          <span className="inline-flex items-center gap-1.5 text-text-secondary">
            <span className="h-2 w-2 rounded-full bg-text-muted" />
            Inactive
          </span>
          <span className="inline-flex items-center gap-1.5 text-text-secondary">
            <span className="w-4 border-t border-dashed border-text-muted" />
            Dependency Group
          </span>
        </div>

        <div
          aria-hidden="true"
          className="flex h-20 w-44 flex-col justify-between rounded border border-border-subtle bg-bg-mantle p-2.5"
        >
          <div className="flex items-center justify-between font-mono text-[11px]">
            <span className="text-text-muted">Minimap</span>
            <span className="text-accent">{totalNodes} nodes</span>
          </div>
          <div className="grid flex-1 grid-cols-4 gap-1 pt-1.5">
            <div className="rounded-sm border border-border-subtle bg-bg-crust" />
            <div
              className={`rounded-sm border ${
                latestFailed
                  ? 'border-status-danger/50 bg-status-danger/20'
                  : 'border-border-subtle bg-bg-crust'
              }`}
            />
            <div className="rounded-sm border border-border-subtle bg-bg-crust" />
            <div className="rounded-sm border border-border-subtle bg-bg-crust" />
          </div>
        </div>
      </div>
    </div>
  );
}
