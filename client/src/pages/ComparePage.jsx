import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, AlertTriangle, BookmarkPlus, ExternalLink, GitCommit, GitCompare, Info, Package, RotateCcw, Search, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { DiffViewer } from '@/components/comparison/DiffViewer';
import { Badge } from '@/components/ui/Badge';
import { Card, EmptyState } from '@/components/ui/Card';
import { RiskBadge, StatusBadge } from '@/components/ui/StatusBadge';
import { comparisonsApi, deploymentsApi, repositoriesApi } from '@/services/api';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'files', label: 'Files' },
  { id: 'dependencies', label: 'Dependencies' },
  { id: 'commits', label: 'Commits' },
  { id: 'risk', label: 'Risk Analysis' },
];

export function ComparePage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const reportId = searchParams.get('reportId');
  const [repositoryId, setRepositoryId] = useState(searchParams.get('repoId') || '');
  const [baseDeploymentId, setBaseDeploymentId] = useState(
    searchParams.get('baseId') || ''
  );
  const [targetDeploymentId, setTargetDeploymentId] = useState(
    searchParams.get('targetId') || ''
  );
  const [activeTab, setActiveTab] = useState('overview');
  const [fileSearch, setFileSearch] = useState('');
  const [viewType, setViewType] = useState('unified');
  const [analysis, setAnalysis] = useState(null);

  const { data: repositories = [] } = useQuery({
    queryKey: ['repositories'],
    queryFn: repositoriesApi.list,
  });

  const { data: repoDeployments = [] } = useQuery({
    queryKey: ['deployments', repositoryId],
    queryFn: () => deploymentsApi.list({ repositoryId }),
    enabled: Boolean(repositoryId),
  });

  const { data: savedReport, isLoading: reportLoading } = useQuery({
    queryKey: ['comparisons', reportId],
    queryFn: () => comparisonsApi.get(reportId),
    enabled: Boolean(reportId),
  });

  useEffect(() => {
    if (savedReport) {
      setAnalysis(savedReport);
      setRepositoryId(savedReport.repositoryId?._id || savedReport.repositoryId);
      setBaseDeploymentId(
        savedReport.baseDeploymentId?._id || savedReport.baseDeploymentId
      );
      setTargetDeploymentId(
        savedReport.targetDeploymentId?._id || savedReport.targetDeploymentId
      );
    }
  }, [savedReport]);

  const analyzeMutation = useMutation({
    mutationFn: comparisonsApi.analyze,
    onSuccess: (data) => {
      setAnalysis(data);
      toast.success('Comparison analysis complete');
    },
    onError: (err) => toast.error(err.message),
  });

  const saveMutation = useMutation({
    mutationFn: comparisonsApi.save,
    onSuccess: () => {
      toast.success('Comparison report saved to MongoDB');
      queryClient.invalidateQueries({ queryKey: ['comparisons'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const handleCompare = (e) => {
    e.preventDefault();
    if (!repositoryId || !baseDeploymentId || !targetDeploymentId) {
      toast.error('Select a repository, base deployment, and target deployment.');
      return;
    }
    analyzeMutation.mutate({
      repositoryId,
      baseDeploymentId,
      targetDeploymentId,
    });
  };

  const filteredFiles = useMemo(() => {
    if (!analysis?.changedFiles) return [];
    const q = fileSearch.trim().toLowerCase();
    if (!q) return analysis.changedFiles;
    return analysis.changedFiles.filter((f) =>
      f.filename.toLowerCase().includes(q)
    );
  }, [analysis, fileSearch]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/deployments"
            className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-bg-surface px-2.5 py-1.5 text-xs font-medium text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Deployments
          </Link>
          {analysis ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-display text-lg font-semibold text-text-primary">
                {analysis.repository?.fullName || analysis.repositoryId?.fullName}
              </span>
              <span className="font-mono text-xs text-accent">
                {analysis.baseDeployment?.version ||
                  analysis.baseDeploymentId?.version ||
                  analysis.baseCommitSha?.slice(0, 7)}{' '}
                →{' '}
                {analysis.targetDeployment?.version ||
                  analysis.targetDeploymentId?.version ||
                  analysis.targetCommitSha?.slice(0, 7)}
              </span>
              <StatusBadge
                status={
                  analysis.targetDeployment?.status ||
                  analysis.targetDeploymentId?.status ||
                  'successful'
                }
              />
            </div>
          ) : (
            <p className="text-xs text-text-secondary">
              Inspect code diffs, dependency shifts, change-risk rules, and rollback candidates.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {analysis && !reportId && (
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() =>
                saveMutation.mutate({
                  repositoryId,
                  baseDeploymentId,
                  targetDeploymentId,
                })
              }
              className="inline-flex items-center gap-1.5 rounded bg-accent-container px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent hover:text-bg-crust disabled:opacity-50"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              {saveMutation.isPending ? 'Saving...' : 'Save Report'}
            </button>
          )}
        </div>
      </div>

      <Card className="bg-bg-mantle p-3">
        <form
          onSubmit={handleCompare}
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <select
            value={repositoryId}
            onChange={(e) => {
              setRepositoryId(e.target.value);
              setBaseDeploymentId('');
              setTargetDeploymentId('');
            }}
            className="rounded border border-border-subtle bg-bg-crust px-3 py-1.5 text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="">Select repository...</option>
            {repositories.map((r) => (
              <option key={r._id} value={r._id}>
                {r.fullName}
              </option>
            ))}
          </select>

          <select
            value={baseDeploymentId}
            disabled={!repositoryId}
            onChange={(e) => setBaseDeploymentId(e.target.value)}
            className="rounded border border-border-subtle bg-bg-crust px-3 py-1.5 text-xs text-text-primary disabled:opacity-50"
          >
            <option value="">Base deployment...</option>
            {repoDeployments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.version} ({d.environment} · {d.commitSha.slice(0, 7)})
              </option>
            ))}
          </select>

          <select
            value={targetDeploymentId}
            disabled={!repositoryId}
            onChange={(e) => setTargetDeploymentId(e.target.value)}
            className="rounded border border-border-subtle bg-bg-crust px-3 py-1.5 text-xs text-text-primary disabled:opacity-50"
          >
            <option value="">Target deployment...</option>
            {repoDeployments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.version} ({d.environment} · {d.commitSha.slice(0, 7)})
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={analyzeMutation.isPending}
            className="inline-flex items-center justify-center gap-1.5 rounded bg-accent-container px-4 py-1.5 text-xs font-medium text-white hover:bg-accent hover:text-bg-crust disabled:opacity-50"
          >
            <GitCompare className="h-3.5 w-3.5" />
            {analyzeMutation.isPending ? 'Analyzing...' : 'Compare'}
          </button>
        </form>
      </Card>

      {(analyzeMutation.isPending || reportLoading) && (
        <Card className="h-48 animate-pulse bg-bg-surface/60" />
      )}

      {!analysis && !analyzeMutation.isPending && !reportLoading && (
        <EmptyState
          icon={GitCompare}
          title="Select two deployments to compare"
          description="Choose a repository, a base deployment, and a target deployment above to inspect diffs, dependency upgrades, and heuristic risk."
        />
      )}

      {analysis && (
        <div className="space-y-6">
          {analysis.isIncomplete && (
            <Card className="border-status-warning/40 bg-status-warning/10 p-3.5 text-xs text-status-warning flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                This comparison is marked incomplete because one or more large patches were truncated or omitted by upstream GitHub API limits.
              </span>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <div className="text-xs text-text-muted">Commits</div>
              <div className="mt-1 font-mono text-xl font-semibold text-text-primary">
                {analysis.summary?.totalCommits ?? 0}
              </div>
              <div className="mt-1 font-mono text-[11px] text-text-muted">
                {analysis.baseCommitSha?.slice(0, 7)} → {analysis.targetCommitSha?.slice(0, 7)}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-text-muted">Changed Files</div>
              <div className="mt-1 font-mono text-xl font-semibold text-text-primary">
                {analysis.summary?.changedFilesCount ?? 0}
              </div>
              <div className="mt-1 font-mono text-[11px] text-text-muted">
                +{analysis.summary?.addedFiles ?? 0} added · ~{analysis.summary?.modifiedFiles ?? 0} mod · -{analysis.summary?.deletedFiles ?? 0} del
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-text-muted">Line Diff</div>
              <div className="mt-1 font-mono text-xl font-semibold">
                <span className="text-status-success">
                  +{analysis.summary?.totalAdditions ?? 0}
                </span>{' '}
                <span className="text-status-danger">
                  -{analysis.summary?.totalDeletions ?? 0}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-text-muted">
                Status: {analysis.summary?.compareStatus}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-xs text-text-muted">Heuristic Change Risk</div>
              <div className="mt-2">
                <RiskBadge level={analysis.riskLevel} score={analysis.riskScore} />
              </div>
              <div className="mt-1.5 text-[11px] text-text-muted">
                {analysis.riskReasons?.length ?? 0} rule(s) triggered
              </div>
            </Card>
          </div>

          {analysis.rollbackCandidate && (
            <Card className="border-status-warning/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-medium text-status-warning">
                    <RotateCcw className="h-4 w-4" />
                    <span>{analysis.rollbackCandidate.label}</span>
                  </div>
                  <p className="text-xs text-text-secondary">
                    {analysis.rollbackCandidate.reason}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-text-primary pt-1">
                    <span>Version: {analysis.rollbackCandidate.version}</span>
                    <span>SHA: {analysis.rollbackCandidate.commitSha.slice(0, 7)}</span>
                    <span>
                      Deployed:{' '}
                      {new Date(analysis.rollbackCandidate.deployedAt).toLocaleString()}
                    </span>
                  </div>
                </div>
                {analysis.rollbackCandidate.githubCommitUrl && (
                  <a
                    href={analysis.rollbackCandidate.githubCommitUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-border-subtle bg-bg-mantle px-2.5 py-1.5 text-xs text-accent hover:border-border-strong"
                  >
                    View Commit <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </Card>
          )}

          <div className="inline-flex flex-wrap items-center gap-1 rounded border border-border-subtle bg-bg-mantle p-1">
            {TABS.map((tab) => {
              const count =
                tab.id === 'files'
                  ? analysis.changedFiles?.length ?? 0
                  : tab.id === 'dependencies'
                  ? analysis.dependencyChanges?.length ?? 0
                  : tab.id === 'commits'
                  ? analysis.commits?.length ?? 0
                  : tab.id === 'risk'
                  ? analysis.riskReasons?.length ?? 0
                  : null;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                    activeTab === tab.id
                      ? 'bg-bg-elevated text-text-primary'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {tab.label}
                  {count !== null ? ` (${count})` : ''}
                </button>
              );
            })}
          </div>

          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card className="p-5 space-y-3">
                <h2 className="text-sm font-medium text-text-primary">
                  Deployment Comparison Context
                </h2>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between rounded border border-border-subtle bg-bg-mantle p-3">
                    <div>
                      <div className="text-text-muted">Base Deployment</div>
                      <div className="mt-0.5 font-mono font-medium text-text-primary">
                        {analysis.baseDeployment?.version ||
                          analysis.baseDeploymentId?.version ||
                          analysis.baseCommitSha.slice(0, 7)}
                      </div>
                    </div>
                    <StatusBadge
                      status={
                        analysis.baseDeployment?.status ||
                        analysis.baseDeploymentId?.status ||
                        'successful'
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between rounded border border-border-subtle bg-bg-mantle p-3">
                    <div>
                      <div className="text-text-muted">Target Deployment</div>
                      <div className="mt-0.5 font-mono font-medium text-text-primary">
                        {analysis.targetDeployment?.version ||
                          analysis.targetDeploymentId?.version ||
                          analysis.targetCommitSha.slice(0, 7)}
                      </div>
                    </div>
                    <StatusBadge
                      status={
                        analysis.targetDeployment?.status ||
                        analysis.targetDeploymentId?.status ||
                        'successful'
                      }
                    />
                  </div>
                </div>
              </Card>

              <Card className="p-5 space-y-3">
                <h2 className="text-sm font-medium text-text-primary">
                  Files Requiring Investigation
                </h2>
                {analysis.riskReasons?.length > 0 ? (
                  <ul className="space-y-2 text-xs">
                    {analysis.riskReasons.map((r) => (
                      <li
                        key={r.ruleId}
                        className="rounded border border-border-subtle bg-bg-mantle p-2.5"
                      >
                        <div className="flex items-center justify-between font-medium text-text-primary">
                          <span>{r.title}</span>
                          <Badge variant="warning">+{r.points} pts</Badge>
                        </div>
                        <div className="mt-1 font-mono text-[11px] text-text-muted">
                          {r.affectedFiles.join(', ')}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-text-muted">
                    No high-risk file patterns or major dependency upgrades detected.
                  </p>
                )}
              </Card>
            </div>
          )}

          {activeTab === 'files' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
              <Card className="p-3 lg:col-span-1 h-fit">
                <div className="relative mb-3">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-text-muted" />
                  <input
                    type="text"
                    value={fileSearch}
                    onChange={(e) => setFileSearch(e.target.value)}
                    placeholder="Filter changed files..."
                    className="w-full rounded border border-border-subtle bg-bg-mantle py-1.5 pl-8 pr-2.5 font-mono text-xs text-text-primary focus:border-accent focus:outline-none"
                  />
                </div>
                <div className="max-h-96 space-y-1 overflow-y-auto">
                  {filteredFiles.map((f) => (
                    <div
                      key={f.filename}
                      className="flex items-center justify-between gap-2 rounded px-2 py-1 text-[11px] hover:bg-bg-mantle"
                    >
                      <span className="truncate font-mono text-text-secondary">
                        {f.filename}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-text-muted">
                        +{f.additions}/-{f.deletions}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>

              <div className="space-y-4 lg:col-span-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-text-secondary">
                    Showing {filteredFiles.length} changed file(s)
                  </span>
                  <div className="inline-flex rounded border border-border-subtle bg-bg-mantle p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setViewType('unified')}
                      className={`rounded px-2.5 py-1 ${
                        viewType === 'unified'
                          ? 'bg-bg-surface text-accent'
                          : 'text-text-muted'
                      }`}
                    >
                      Unified
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewType('split')}
                      className={`rounded px-2.5 py-1 ${
                        viewType === 'split'
                          ? 'bg-bg-surface text-accent'
                          : 'text-text-muted'
                      }`}
                    >
                      Split
                    </button>
                  </div>
                </div>

                {filteredFiles.map((file) => (
                  <DiffViewer
                    key={file.filename}
                    file={file}
                    viewType={viewType}
                  />
                ))}
              </div>
            </div>
          )}

          {activeTab === 'dependencies' && (
            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
                <Package className="h-4 w-4 text-accent" />
                <span>Dependency Manifest Changes (package.json)</span>
              </div>
              <p className="text-xs text-text-muted">
                Classifications compare declared version ranges using semver; exact lockfile versions are not inferred when only ranges are present.
              </p>

              {analysis.dependencyChanges?.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border-subtle text-text-muted">
                      <tr>
                        <th className="py-2 pr-4">Package</th>
                        <th className="py-2 pr-4">Section</th>
                        <th className="py-2 pr-4">Base</th>
                        <th className="py-2 pr-4">Target</th>
                        <th className="py-2">Classification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle font-mono">
                      {analysis.dependencyChanges.map((dep) => (
                        <tr key={`${dep.section}-${dep.name}`}>
                          <td className="py-2 pr-4 text-text-primary">{dep.name}</td>
                          <td className="py-2 pr-4 text-text-muted">{dep.section}</td>
                          <td className="py-2 pr-4 text-text-secondary">
                            {dep.baseVersion || '—'}
                          </td>
                          <td className="py-2 pr-4 text-text-secondary">
                            {dep.targetVersion || '—'}
                          </td>
                          <td className="py-2">
                            <Badge
                              variant={
                                dep.changeType === 'major_upgrade'
                                  ? 'danger'
                                  : dep.changeType === 'removed' ||
                                    dep.changeType === 'downgrade'
                                  ? 'warning'
                                  : 'accent'
                              }
                            >
                              {dep.changeType}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-text-muted">
                  No package.json dependency changes detected between these commits.
                </p>
              )}
            </Card>
          )}

          {activeTab === 'commits' && (
            <Card className="p-5 space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-medium text-text-primary">
                <GitCommit className="h-4 w-4 text-accent" />
                <span>Commits ({analysis.commits?.length ?? 0})</span>
              </h2>
              {analysis.commits?.length > 0 ? (
                <div className="space-y-2">
                  {analysis.commits.map((c) => (
                    <div
                      key={c.sha}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-border-subtle bg-bg-mantle px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="text-text-primary">
                          {c.message.split('\n')[0]}
                        </div>
                        <div className="mt-0.5 text-[11px] text-text-muted">
                          {c.authorName}
                          {c.date ? ` · ${new Date(c.date).toLocaleString()}` : ''}
                        </div>
                      </div>
                      <span className="font-mono text-accent">{c.sha.slice(0, 7)}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-text-muted">No commits between these deployments.</p>
              )}
            </Card>
          )}

          {activeTab === 'risk' && (
            <Card className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-medium text-text-primary">
                  <ShieldAlert className="h-4 w-4 text-status-warning" />
                  <span>Deterministic Risk Rules</span>
                </h2>
                <RiskBadge level={analysis.riskLevel} score={analysis.riskScore} />
              </div>

              <div className="flex items-start gap-2 rounded border border-border-subtle bg-bg-mantle p-3 text-xs text-text-secondary">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <span>
                  {analysis.summary?.disclaimer ||
                    'Heuristic change-risk indicator based on deterministic rules, not a statistical probability of failure or root-cause diagnosis.'}
                </span>
              </div>

              {analysis.riskReasons?.length > 0 ? (
                <div className="space-y-3">
                  {analysis.riskReasons.map((rule) => (
                    <div
                      key={rule.ruleId}
                      className="rounded border border-border-subtle bg-bg-mantle p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-text-primary">
                          {rule.title}
                        </span>
                        <Badge variant="warning">+{rule.points} pts</Badge>
                      </div>
                      <p className="text-xs text-text-secondary">{rule.reason}</p>
                      <p className="text-xs text-accent">
                        Recommendation: {rule.recommendation}
                      </p>
                      <div className="font-mono text-[11px] text-text-muted">
                        Affected: {rule.affectedFiles.join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-text-muted">
                  No risk rules triggered for this comparison.
                </p>
              )}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
