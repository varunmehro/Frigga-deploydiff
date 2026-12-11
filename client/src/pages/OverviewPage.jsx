import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  FolderGit2,
  GitCompare,
  Rocket,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, EmptyState } from '@/components/ui/Card';
import { RiskBadge, StatusBadge } from '@/components/ui/StatusBadge';
import { dashboardApi } from '@/services/api';

function StatCard({ label, value, icon, accentClass = 'text-accent' }) {
  const Icon = icon;
  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-text-secondary">{label}</span>
        <Icon className={`h-4 w-4 ${accentClass}`} />
      </div>
      <div className="mt-2 font-mono text-2xl font-semibold text-text-primary">
        {value}
      </div>
    </Card>
  );
}

export function OverviewPage() {
  const {
    data: stats,
    isLoading: statsLoading,
    isError: statsError,
  } = useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: dashboardApi.stats,
  });

  const { data: activity, isLoading: activityLoading } = useQuery({
    queryKey: ['dashboard', 'activity'],
    queryFn: dashboardApi.activity,
  });

  const statusChartData = stats
    ? [
        { name: 'Successful', count: stats.successfulDeployments },
        { name: 'Failed', count: stats.failedDeployments },
        { name: 'Pending', count: stats.pendingDeployments },
        { name: 'Cancelled', count: stats.cancelledDeployments },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            Overview
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Deployment intelligence, change-risk analysis, and regression investigation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/repositories"
            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:border-border-strong"
          >
            <FolderGit2 className="h-3.5 w-3.5 text-accent" />
            Import Repository
          </Link>
          <Link
            to="/deployments"
            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:border-border-strong"
          >
            <Rocket className="h-3.5 w-3.5 text-accent" />
            Record Deployment
          </Link>
          <Link
            to="/compare"
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-bg-crust hover:opacity-90"
          >
            <GitCompare className="h-3.5 w-3.5" />
            Compare Deployments
          </Link>
        </div>
      </div>

      {statsError && (
        <Card className="border-status-danger/40 p-4 text-xs text-status-danger">
          Unable to load dashboard metrics. Ensure the backend server and MongoDB are running.
        </Card>
      )}

      {statsLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i} className="h-24 animate-pulse bg-bg-surface/60" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Connected Repositories"
            value={stats?.totalRepositories ?? 0}
            icon={FolderGit2}
          />
          <StatCard
            label="Total Deployments"
            value={stats?.totalDeployments ?? 0}
            icon={Rocket}
          />
          <StatCard
            label="Successful"
            value={stats?.successfulDeployments ?? 0}
            icon={CheckCircle2}
            accentClass="text-status-success"
          />
          <StatCard
            label="Failed"
            value={stats?.failedDeployments ?? 0}
            icon={XCircle}
            accentClass="text-status-danger"
          />
          <StatCard
            label="Success Rate"
            value={`${stats?.successRate ?? 0}%`}
            icon={TrendingUp}
            accentClass="text-accent-lavender"
          />
        </div>
      )}

      {!statsLoading && stats?.totalRepositories === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No repositories connected yet"
          description="Import a public GitHub repository to start tracking deployments, comparing releases, and analyzing change risk."
          action={
            <Link
              to="/repositories"
              className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-bg-crust hover:opacity-90"
            >
              <FolderGit2 className="h-3.5 w-3.5" />
              Import Your First Repository
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h2 className="text-sm font-medium text-text-primary">
              Deployment Frequency
            </h2>
            <p className="mt-0.5 text-xs text-text-muted">
              Daily deployment volume split by outcome
            </p>
            <div className="mt-4 h-60 w-full">
              {stats?.deploymentFrequency?.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.deploymentFrequency}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#313244" />
                    <XAxis dataKey="date" tick={{ fill: '#7f849c', fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#7f849c', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#181825',
                        borderColor: '#313244',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="successful" stackId="a" fill="#a6e3a1" name="Successful" />
                    <Bar dataKey="failed" stackId="a" fill="#f38ba8" name="Failed" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-text-muted">
                  No deployment history recorded yet.
                </div>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-medium text-text-primary">
              Successful vs Failed Deployments
            </h2>
            <p className="mt-0.5 text-xs text-text-muted">
              Outcome distribution across all recorded deployments
            </p>
            <div className="mt-4 h-60 w-full">
              {stats?.totalDeployments > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#313244" />
                    <XAxis dataKey="name" tick={{ fill: '#7f849c', fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fill: '#7f849c', fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#181825',
                        borderColor: '#313244',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#89b4fa" name="Deployments" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-text-muted">
                  Record or sync deployments to view outcome breakdown.
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-text-primary">
              Recent Deployment Activity
            </h2>
            <Link to="/deployments" className="text-xs text-accent hover:underline">
              View all
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {activityLoading ? (
              <p className="text-xs text-text-muted">Loading activity...</p>
            ) : activity?.recentDeployments?.length > 0 ? (
              activity.recentDeployments.map((dep) => (
                <div
                  key={dep._id}
                  className="flex items-center justify-between gap-3 rounded border border-border-subtle bg-bg-mantle/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-medium text-text-primary">
                        {dep.version}
                      </span>
                      <span className="text-xs text-text-muted">
                        {dep.repositoryId?.fullName}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-text-muted">
                      {dep.environment} · {dep.commitSha.slice(0, 7)}
                    </div>
                  </div>
                  <StatusBadge status={dep.status} />
                </div>
              ))
            ) : (
              <p className="text-xs text-text-muted">No recent deployments.</p>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-medium text-text-primary">
              <AlertTriangle className="h-4 w-4 text-status-warning" />
              Recent Medium/High-Risk Comparisons
            </h2>
            <Link to="/reports" className="text-xs text-accent hover:underline">
              All reports
            </Link>
          </div>
          <div className="mt-4 space-y-2.5">
            {activityLoading ? (
              <p className="text-xs text-text-muted">Loading comparisons...</p>
            ) : activity?.highRiskComparisons?.length > 0 ? (
              activity.highRiskComparisons.map((cmp) => (
                <Link
                  key={cmp._id}
                  to={`/compare?reportId=${cmp._id}`}
                  className="flex items-center justify-between gap-3 rounded border border-border-subtle bg-bg-mantle/60 px-3 py-2 hover:border-border-strong"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-text-primary">
                      {cmp.repositoryId?.fullName}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-text-muted">
                      {cmp.baseDeploymentId?.version || cmp.baseCommitSha.slice(0, 7)} →{' '}
                      {cmp.targetDeploymentId?.version || cmp.targetCommitSha.slice(0, 7)}
                    </div>
                  </div>
                  <RiskBadge level={cmp.riskLevel} score={cmp.riskScore} />
                </Link>
              ))
            ) : (
              <p className="text-xs text-text-muted">
                No medium or high-risk comparisons saved yet.
              </p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
