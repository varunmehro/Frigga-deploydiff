import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ExternalLink,
  FolderGit2,
  GitBranch,
  GitCompare,
  RotateCcw,
  Rocket,
  SlidersHorizontal,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TopologyCanvas } from '@/components/services/TopologyCanvas';
import { Badge } from '@/components/ui/Badge';
import { Card, EmptyState } from '@/components/ui/Card';
import { RiskBadge, StatusBadge } from '@/components/ui/StatusBadge';
import { dashboardApi, repositoriesApi } from '@/services/api';

function formatRelativeTime(dateInput) {
  if (!dateInput) return '—';
  const diffMs = Date.now() - new Date(dateInput).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function Sparkline({ colorClass, points }) {
  return (
    <svg
      viewBox="0 0 80 24"
      className={`h-6 w-20 ${colorClass}`}
      fill="none"
      aria-hidden="true"
    >
      <polyline
        points={points}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function KpiCard({ title, period, value, valueClass = 'text-text-primary', subtitle, subtitleClass = 'text-text-secondary', sparkColor, sparkPoints }) {
  return (
    <Card className="flex h-full flex-col justify-between gap-2 bg-bg-mantle p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-medium text-text-secondary">{title}</h2>
        <span className="text-[11px] text-text-muted">{period}</span>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className={`font-display text-4xl font-bold tabular-nums tracking-tight ${valueClass}`}>
          {value}
        </span>
        <Sparkline colorClass={sparkColor} points={sparkPoints} />
      </div>
      <span className={`text-[11px] font-medium tabular-nums ${subtitleClass}`}>
        {subtitle}
      </span>
    </Card>
  );
}

const OVERVIEW_STORAGE_KEY = 'deploydiff-overview-widgets';

const OVERVIEW_WIDGETS = [
  { id: 'kpis', label: 'KPI Metrics Row' },
  { id: 'investigation', label: 'Deployment Investigation' },
  { id: 'chart', label: 'Frequency & Failures Chart' },
  { id: 'servicesTopology', label: 'Services & Topology' },
  { id: 'recentDeployments', label: 'Recent Deployments Table' },
  { id: 'highRiskComparisons', label: 'Medium & High-Risk Comparisons' },
];

const DEFAULT_VISIBILITY = {
  kpis: true,
  investigation: true,
  chart: true,
  servicesTopology: true,
  recentDeployments: true,
  highRiskComparisons: true,
};

function loadWidgetVisibility() {
  try {
    const raw = localStorage.getItem(OVERVIEW_STORAGE_KEY);
    if (!raw) return DEFAULT_VISIBILITY;
    return { ...DEFAULT_VISIBILITY, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_VISIBILITY;
  }
}

export function OverviewPage() {
  const [selectedRepoId, setSelectedRepoId] = useState('');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [visibleWidgets, setVisibleWidgets] = useState(loadWidgetVisibility);

  useEffect(() => {
    localStorage.setItem(OVERVIEW_STORAGE_KEY, JSON.stringify(visibleWidgets));
  }, [visibleWidgets]);

  const toggleWidget = (id) => {
    setVisibleWidgets((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const resetWidgets = () => {
    setVisibleWidgets(DEFAULT_VISIBILITY);
  };

  const visibleCount = Object.values(visibleWidgets).filter(Boolean).length;

  const { data: repositories = [] } = useQuery({
    queryKey: ['repositories'],
    queryFn: repositoriesApi.list,
  });

  const selectedRepo = useMemo(
    () => repositories.find((r) => r._id === selectedRepoId) || null,
    [repositories, selectedRepoId]
  );

  const {
    data: stats,
    isLoading: statsLoading,
    isError: statsError,
  } = useQuery({
    queryKey: ['dashboard', 'stats', selectedRepoId],
    queryFn: () => dashboardApi.stats(selectedRepoId),
  });

  const { data: activity, isLoading: activityLoading } = useQuery({
    queryKey: ['dashboard', 'activity', selectedRepoId],
    queryFn: () => dashboardApi.activity(selectedRepoId),
  });

  const recentDeployments = activity?.recentDeployments || [];
  const highRiskComparisons = activity?.highRiskComparisons || [];

  const focusDeployment =
    recentDeployments.find((d) => d.status === 'failed') || recentDeployments[0] || null;
  const focusComparison = highRiskComparisons[0] || null;

  return (
    <div className="space-y-6">
      {/* Project Selector + Customize Bar */}
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label
              htmlFor="overview-repo-select"
              className="text-xs font-medium text-text-secondary"
            >
              Project:
            </label>
            <select
              id="overview-repo-select"
              value={selectedRepoId}
              onChange={(e) => setSelectedRepoId(e.target.value)}
              className="rounded border border-border-subtle bg-bg-surface px-3 py-1.5 font-mono text-xs text-text-primary focus:border-accent focus:outline-none"
            >
              <option value="">All Repositories ({repositories.length})</option>
              {repositories.map((repo) => (
                <option key={repo._id} value={repo._id}>
                  {repo.fullName}
                </option>
              ))}
            </select>
          </div>

          {selectedRepo && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="accent">{selectedRepo.language || 'Unknown'}</Badge>
              <Badge>
                <GitBranch className="h-3 w-3" />
                {selectedRepo.defaultBranch}
              </Badge>
              <a
                href={selectedRepo.githubUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
              >
                GitHub <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-text-muted sm:inline">
            {visibleCount}/{OVERVIEW_WIDGETS.length} sections
          </span>
          <div className="relative">
          <button
            type="button"
            onClick={() => setCustomizeOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:border-border-strong"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-accent" />
            Customize View
          </button>

          {customizeOpen && (
            <div className="absolute right-0 z-30 mt-2 w-72 rounded-md border border-border-strong bg-bg-surface p-3 shadow-lg">
              <div className="mb-2 flex items-center justify-between border-b border-border-subtle pb-2">
                <span className="text-xs font-semibold text-text-primary">
                  Visible Sections
                </span>
                <button
                  type="button"
                  onClick={resetWidgets}
                  className="inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset
                </button>
              </div>
              <div className="space-y-1.5">
                {OVERVIEW_WIDGETS.map((widget) => (
                  <label
                    key={widget.id}
                    className="flex cursor-pointer items-center justify-between rounded px-2 py-1.5 text-xs text-text-secondary hover:bg-bg-mantle hover:text-text-primary"
                  >
                    <span>{widget.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(visibleWidgets[widget.id])}
                      onChange={() => toggleWidget(widget.id)}
                      className="h-3.5 w-3.5 accent-accent"
                    />
                  </label>
                ))}
              </div>
            </div>
            )}
          </div>
        </div>
      </div>

      {statsError && (
        <Card className="border-status-danger/40 bg-bg-mantle p-4 text-xs text-status-danger">
          Unable to load dashboard metrics. Ensure the backend server and MongoDB are running.
        </Card>
      )}

      {/* Row 1: 4 KPI Cards */}
      {visibleWidgets.kpis &&
        (statsLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="h-28 animate-pulse bg-bg-mantle/70" />
            ))}
          </div>
        ) : (
          <section
            aria-label="Deployment metrics"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <KpiCard
              title="Deploy Success Rate"
              period="All recorded"
              value={`${stats?.successRate ?? 0}%`}
              subtitle={`${stats?.successfulDeployments ?? 0} of ${stats?.totalDeployments ?? 0} successful`}
              subtitleClass={
                (stats?.successRate ?? 0) >= 80
                  ? 'text-status-success'
                  : 'text-status-warning'
              }
              sparkColor="text-status-success"
              sparkPoints="2,18 14,14 26,16 38,8 50,10 62,12 78,6"
            />
            <KpiCard
              title="Failed Deploys"
              period="All recorded"
              value={stats?.failedDeployments ?? 0}
              valueClass="text-status-danger"
              subtitle={`Across ${stats?.totalRepositories ?? 0} connected repo(s)`}
              sparkColor="text-status-danger"
              sparkPoints="2,20 14,20 26,18 38,14 50,16 62,8 78,4"
            />
            <KpiCard
              title={selectedRepo ? 'Avg Risk Score' : 'Connected Repos'}
              period={selectedRepo ? `${stats?.totalComparisons ?? 0} reports` : 'GitHub REST'}
              value={
                selectedRepo
                  ? `${stats?.avgRiskScore ?? 0}/100`
                  : stats?.totalRepositories ?? 0
              }
              subtitle={
                selectedRepo
                  ? `${stats?.highRiskCount ?? 0} high-risk comparison(s)`
                  : `${stats?.totalComparisons ?? 0} saved comparison(s)`
              }
              subtitleClass="text-status-info"
              sparkColor="text-status-info"
              sparkPoints="2,14 14,12 26,12 38,10 50,10 62,8 78,8"
            />
            <KpiCard
              title="Total Deployments"
              period="GitHub + Manual"
              value={stats?.totalDeployments ?? 0}
              subtitle={`${stats?.pendingDeployments ?? 0} pending · ${stats?.cancelledDeployments ?? 0} cancelled`}
              sparkColor="text-status-warning"
              sparkPoints="2,18 14,16 26,12 38,14 50,10 62,12 78,8"
            />
          </section>
        ))}

      {visibleCount === 0 && (
        <EmptyState
          icon={SlidersHorizontal}
          title="All overview sections are hidden"
          description="Use Customize View above to choose which metrics, charts, and tables appear on your Overview."
          action={
            <button
              type="button"
              onClick={resetWidgets}
              className="rounded bg-accent-container px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent hover:text-bg-crust"
            >
              Restore Default View
            </button>
          }
        />
      )}

      {!statsLoading && stats?.totalRepositories === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No repositories connected yet"
          description="Import a public GitHub repository to start tracking deployments, comparing releases, and analyzing change risk."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                to="/repositories"
                className="inline-flex items-center gap-1.5 rounded bg-accent-container px-3.5 py-2 text-xs font-medium text-white hover:bg-accent hover:text-bg-crust"
              >
                <FolderGit2 className="h-3.5 w-3.5" />
                Import Repository
              </Link>
              <Link
                to="/compare"
                className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-bg-surface px-3.5 py-2 text-xs font-medium text-text-primary hover:border-border-strong"
              >
                <GitCompare className="h-3.5 w-3.5" />
                Open Compare
              </Link>
            </div>
          }
        />
      ) : (
        <>
          {/* Row 2: Regression Focus (7 cols) + Trend Chart (5 cols) */}
          {(visibleWidgets.investigation || visibleWidgets.chart) && (
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {visibleWidgets.investigation && (
                <Card
                  className={`flex flex-col justify-between gap-4 bg-bg-mantle p-4 ${
                    visibleWidgets.chart ? 'lg:col-span-7' : 'lg:col-span-12'
                  }`}
                >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-text-primary">
                    {focusDeployment
                      ? `Deployment Investigation · ${focusDeployment.version}`
                      : 'Deployment Investigation'}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    {focusDeployment
                      ? `${focusDeployment.repositoryId?.fullName || 'Repository'} (${focusDeployment.environment}) · ${formatRelativeTime(focusDeployment.deployedAt)}`
                      : 'Record deployments to inspect release impact and rollback targets.'}
                  </p>
                </div>
                <Link
                  to={
                    focusComparison
                      ? `/compare?reportId=${focusComparison._id}`
                      : '/compare'
                  }
                  className="rounded border border-border-subtle bg-bg-surface px-2.5 py-1 text-[11px] font-medium text-accent hover:bg-bg-elevated"
                >
                  Inspect Root Cause
                </Link>
              </div>

              <div className="grid grid-cols-1 items-center gap-3 rounded border border-border-subtle bg-bg-crust p-4 sm:grid-cols-3">
                {/* Repository / Source */}
                <div className="flex flex-col gap-1 rounded border border-border-subtle bg-bg-mantle p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-text-primary truncate">
                      {focusDeployment?.repositoryId?.fullName || 'No Repo'}
                    </span>
                    <span className="h-2 w-2 rounded-full bg-accent" />
                  </div>
                  <span className="font-mono text-[11px] text-text-muted">
                    Ref: {focusDeployment?.ref || 'main'}
                  </span>
                  <span className="font-mono text-[11px] text-text-secondary">
                    Source: {focusDeployment?.source || '—'}
                  </span>
                </div>

                {/* Target Deployment */}
                <div
                  className={`flex flex-col gap-1 rounded border p-3 ${
                    focusDeployment?.status === 'failed'
                      ? 'border-status-danger/50 bg-status-danger/10'
                      : 'border-border-subtle bg-bg-mantle'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-xs font-semibold text-text-primary">
                      {focusDeployment?.version || 'No Deploy'}
                    </span>
                    {focusDeployment && (
                      <Badge
                        variant={
                          focusDeployment.status === 'failed' ? 'danger' : 'success'
                        }
                      >
                        {focusDeployment.status === 'failed' ? 'Failed' : 'Target'}
                      </Badge>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-text-secondary">
                    {focusDeployment
                      ? `sha ${focusDeployment.commitSha.slice(0, 7)}`
                      : 'No commit SHA'}
                  </span>
                  <span className="font-mono text-[11px] text-text-muted">
                    Env: {focusDeployment?.environment || '—'}
                  </span>
                </div>

                {/* Downstream / Comparison & Rollback */}
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between rounded border border-border-subtle bg-bg-mantle px-3 py-2">
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-text-primary">
                        Risk Analysis
                      </span>
                      <span className="font-mono text-[11px] text-text-muted">
                        {focusComparison
                          ? `${focusComparison.riskScore}/100 (${focusComparison.riskLevel})`
                          : 'Run compare'}
                      </span>
                    </div>
                    <span
                      className={`h-2 w-2 rounded-full ${
                        focusComparison?.riskLevel === 'high'
                          ? 'bg-status-danger'
                          : focusComparison?.riskLevel === 'medium'
                          ? 'bg-status-warning'
                          : 'bg-status-success'
                      }`}
                    />
                  </div>

                  <div className="flex items-center justify-between rounded border border-border-subtle bg-bg-mantle px-3 py-2">
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-text-primary">
                        Rollback Target
                      </span>
                      <span className="truncate block font-mono text-[11px] text-status-success">
                        {focusComparison?.rollbackCandidate?.version || 'Not needed'}
                      </span>
                    </div>
                    <span className="h-2 w-2 rounded-full bg-status-success" />
                  </div>
                </div>
                </div>
              </Card>
              )}

              {visibleWidgets.chart && (
                <Card
                  className={`flex flex-col justify-between gap-4 bg-bg-mantle p-4 ${
                    visibleWidgets.investigation ? 'lg:col-span-5' : 'lg:col-span-12'
                  }`}
                >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold text-text-primary">
                    Deployment Frequency & Failures
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Daily successful vs failed rollouts
                  </p>
                </div>
                <Badge variant={stats?.failedDeployments > 0 ? 'danger' : 'success'}>
                  {stats?.failedDeployments ?? 0} failed
                </Badge>
              </div>

              <div className="h-44 rounded border border-border-subtle bg-bg-crust p-3">
                {stats?.deploymentFrequency?.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats.deploymentFrequency}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis
                        dataKey="date"
                        tick={{ fill: '#7c8ba1', fontSize: 10 }}
                        axisLine={{ stroke: '#1e293b' }}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: '#7c8ba1', fontSize: 10 }}
                        axisLine={{ stroke: '#1e293b' }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0d121b',
                          borderColor: '#1e293b',
                          fontSize: '12px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="successful"
                        stroke="#4ade80"
                        fill="#4ade80"
                        fillOpacity={0.15}
                        name="Successful"
                      />
                      <Area
                        type="monotone"
                        dataKey="failed"
                        stroke="#f87171"
                        fill="#f87171"
                        fillOpacity={0.2}
                        name="Failed"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-text-muted">
                    No deployment history recorded yet.
                  </div>
                )}
              </div>
            </Card>
            )}
          </section>
          )}

          {/* Row 2.5: Services & Topology */}
          {visibleWidgets.servicesTopology && (
            <section aria-label="Services and topology" className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-text-primary">
                  Services &amp; Topology
                </h2>
                <Link
                  to="/services"
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Open Full Topology
                </Link>
              </div>
              <TopologyCanvas compact repositoryId={selectedRepoId} />
            </section>
          )}

          {/* Row 3: Recent Deployments Table (7 cols) + High-Risk Comparisons (5 cols) */}
          {(visibleWidgets.recentDeployments || visibleWidgets.highRiskComparisons) && (
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {visibleWidgets.recentDeployments && (
                <div
                  className={`flex flex-col gap-2 ${
                    visibleWidgets.highRiskComparisons
                      ? 'lg:col-span-7'
                      : 'lg:col-span-12'
                  }`}
                >
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-text-primary">
                  Recent Deployments
                </h2>
                <Link
                  to="/deployments"
                  className="text-xs font-medium text-accent hover:underline"
                >
                  View All Deployments
                </Link>
              </div>

              <div className="overflow-x-auto rounded border border-border-subtle bg-bg-mantle">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-border-subtle bg-bg-crust text-[11px] uppercase text-text-muted">
                      <th className="px-4 py-2.5 font-medium">Deploy</th>
                      <th className="px-4 py-2.5 font-medium">Repository</th>
                      <th className="px-4 py-2.5 font-medium">Ref / Notes</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="px-4 py-2.5 font-medium">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle text-xs">
                    {activityLoading ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-text-muted">
                          Loading deployments...
                        </td>
                      </tr>
                    ) : recentDeployments.length > 0 ? (
                      recentDeployments.map((dep) => (
                        <tr
                          key={dep._id}
                          className="hover:bg-bg-surface/70 transition-colors"
                        >
                          <td className="px-4 py-2.5 font-mono text-accent">
                            {dep.version}
                          </td>
                          <td className="px-4 py-2.5 text-text-primary">
                            <div>{dep.repositoryId?.fullName || '—'}</div>
                            <div className="font-mono text-[11px] text-text-muted">
                              {dep.environment}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-text-secondary max-w-[220px] truncate">
                            {dep.notes || `${dep.ref} · ${dep.commitSha.slice(0, 7)}`}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusBadge status={dep.status} />
                          </td>
                          <td className="px-4 py-2.5 text-text-muted tabular-nums">
                            {formatRelativeTime(dep.deployedAt)}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-text-muted">
                          No deployments recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            )}

            {visibleWidgets.highRiskComparisons && (
              <div
                className={`flex flex-col gap-2 ${
                  visibleWidgets.recentDeployments ? 'lg:col-span-5' : 'lg:col-span-12'
                }`}
              >
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-text-primary">
                  Medium & High-Risk Comparisons
                </h2>
                <Link
                  to="/reports"
                  className="text-[11px] text-text-muted hover:text-text-primary"
                >
                  All reports
                </Link>
              </div>

              <div className="divide-y divide-border-subtle rounded border border-border-subtle bg-bg-mantle">
                {activityLoading ? (
                  <div className="p-4 text-xs text-text-muted">
                    Loading risk reports...
                  </div>
                ) : highRiskComparisons.length > 0 ? (
                  highRiskComparisons.map((cmp) => (
                    <div
                      key={cmp._id}
                      className="flex items-start justify-between gap-3 p-3.5"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <RiskBadge level={cmp.riskLevel} score={cmp.riskScore} />
                          <span className="truncate text-xs font-semibold text-text-primary">
                            {cmp.repositoryId?.fullName}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-text-secondary">
                          {cmp.baseDeploymentId?.version || cmp.baseCommitSha.slice(0, 7)} →{' '}
                          {cmp.targetDeploymentId?.version ||
                            cmp.targetCommitSha.slice(0, 7)}
                        </div>
                      </div>
                      <Link
                        to={`/compare?reportId=${cmp._id}`}
                        className="shrink-0 rounded border border-border-subtle bg-bg-surface px-2.5 py-1 text-[11px] font-medium text-accent hover:bg-bg-elevated"
                      >
                        Diff
                      </Link>
                    </div>
                  ))
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 p-6 text-center text-xs text-text-muted">
                    <Rocket className="h-4 w-4 text-text-muted" />
                    <span>No medium or high-risk comparisons saved yet.</span>
                  </div>
                )}
              </div>
            </div>
            )}
          </section>
          )}
        </>
      )}
    </div>
  );
}
