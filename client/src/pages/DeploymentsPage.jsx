import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  GitCompare,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Card, EmptyState } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { deploymentsApi, repositoriesApi } from '@/services/api';

const EMPTY_FORM = {
  repositoryId: '',
  version: '',
  commitSha: '',
  ref: 'main',
  environment: 'production',
  status: 'successful',
  notes: '',
};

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

export function DeploymentsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [repoFilter, setRepoFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [selectedIds, setSelectedIds] = useState([]);
  const [focusedId, setFocusedId] = useState(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data: repositories = [] } = useQuery({
    queryKey: ['repositories'],
    queryFn: repositoriesApi.list,
  });

  const { data: deployments = [], isLoading } = useQuery({
    queryKey: ['deployments', repoFilter, envFilter, statusFilter, search],
    queryFn: () =>
      deploymentsApi.list({
        repositoryId: repoFilter,
        environment: envFilter,
        status: statusFilter,
        search,
      }),
  });

  const { data: recentCommits = [] } = useQuery({
    queryKey: ['repositories', form.repositoryId, 'commits'],
    queryFn: () => repositoriesApi.commits(form.repositoryId, { perPage: 15 }),
    enabled: Boolean(showForm && form.repositoryId),
  });

  const summary = useMemo(() => {
    const counts = { total: deployments.length, successful: 0, pending: 0, failed: 0 };
    for (const d of deployments) {
      if (d.status === 'successful') counts.successful += 1;
      else if (d.status === 'failed') counts.failed += 1;
      else if (d.status === 'pending') counts.pending += 1;
    }
    return counts;
  }, [deployments]);

  const focusedDeployment = useMemo(() => {
    if (deployments.length === 0) return null;
    return deployments.find((d) => d._id === focusedId) || deployments[0];
  }, [deployments, focusedId]);

  const previousDeploymentForFocused = useMemo(() => {
    if (!focusedDeployment) return null;
    const repoId = focusedDeployment.repositoryId?._id || focusedDeployment.repositoryId;
    const targetTime = new Date(focusedDeployment.deployedAt).getTime();
    return (
      deployments.find((d) => {
        if (d._id === focusedDeployment._id) return false;
        const dRepoId = d.repositoryId?._id || d.repositoryId;
        return (
          dRepoId === repoId &&
          d.environment === focusedDeployment.environment &&
          new Date(d.deployedAt).getTime() <= targetTime
        );
      }) || null
    );
  }, [deployments, focusedDeployment]);

  const rollbackCandidateForFocused = useMemo(() => {
    if (!focusedDeployment || focusedDeployment.status !== 'failed') return null;
    const repoId = focusedDeployment.repositoryId?._id || focusedDeployment.repositoryId;
    const targetTime = new Date(focusedDeployment.deployedAt).getTime();
    return (
      deployments.find((d) => {
        if (d._id === focusedDeployment._id) return false;
        const dRepoId = d.repositoryId?._id || d.repositoryId;
        return (
          dRepoId === repoId &&
          d.environment === focusedDeployment.environment &&
          d.status === 'successful' &&
          new Date(d.deployedAt).getTime() <= targetTime
        );
      }) || null
    );
  }, [deployments, focusedDeployment]);

  const createMutation = useMutation({
    mutationFn: deploymentsApi.create,
    onSuccess: (created) => {
      toast.success('Deployment recorded');
      setShowForm(false);
      setForm(EMPTY_FORM);
      setFocusedId(created._id);
      queryClient.invalidateQueries({ queryKey: ['deployments'] });
      queryClient.invalidateQueries({ queryKey: ['repositories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }) => deploymentsApi.update(id, payload),
    onSuccess: () => {
      toast.success('Deployment updated');
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      queryClient.invalidateQueries({ queryKey: ['deployments'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: deploymentsApi.remove,
    onSuccess: () => {
      toast.success('Deployment deleted');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['deployments'] });
      queryClient.invalidateQueries({ queryKey: ['repositories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const syncMutation = useMutation({
    mutationFn: deploymentsApi.syncFromGitHub,
    onSuccess: (res) => {
      toast.success(
        `GitHub sync complete: ${res.importedCount} imported, ${res.updatedCount} updated`
      );
      queryClient.invalidateQueries({ queryKey: ['deployments'] });
      queryClient.invalidateQueries({ queryKey: ['repositories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreateForm = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      repositoryId: repoFilter || repositories[0]?._id || '',
    });
    setShowForm(true);
  };

  const openEditForm = (dep) => {
    setEditingId(dep._id);
    setForm({
      repositoryId: dep.repositoryId?._id || dep.repositoryId,
      version: dep.version,
      commitSha: dep.commitSha,
      ref: dep.ref,
      environment: dep.environment,
      status: dep.status,
      notes: dep.notes || '',
    });
    setShowForm(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (editingId) {
      updateMutation.mutate({
        id: editingId,
        payload: {
          version: form.version,
          commitSha: form.commitSha,
          ref: form.ref,
          environment: form.environment,
          status: form.status,
          notes: form.notes,
        },
      });
    } else {
      createMutation.mutate(form);
    }
  };

  const toggleSelection = (dep) => {
    setSelectedIds((prev) => {
      if (prev.includes(dep._id)) {
        return prev.filter((id) => id !== dep._id);
      }
      if (prev.length >= 2) {
        return [prev[1], dep._id];
      }
      return [...prev, dep._id];
    });
  };

  const handleCompareSelected = () => {
    if (selectedIds.length !== 2) return;
    const first = deployments.find((d) => d._id === selectedIds[0]);
    const second = deployments.find((d) => d._id === selectedIds[1]);
    if (!first || !second) return;

    const repoA = first.repositoryId?._id || first.repositoryId;
    const repoB = second.repositoryId?._id || second.repositoryId;
    if (repoA !== repoB) {
      toast.error('Please select two deployments from the same repository.');
      return;
    }

    navigate(
      `/compare?repoId=${repoA}&baseId=${first._id}&targetId=${second._id}`
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-text-secondary">
          Click any deployment row to inspect commit details, source, and rollback candidates.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length === 2 && (
            <button
              type="button"
              onClick={handleCompareSelected}
              className="inline-flex items-center gap-1.5 rounded border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/25"
            >
              <GitCompare className="h-3.5 w-3.5" />
              Compare Selected (2)
            </button>
          )}
          <button
            type="button"
            disabled={!repoFilter || syncMutation.isPending}
            onClick={() => syncMutation.mutate(repoFilter)}
            title={
              repoFilter
                ? 'Sync deployments from GitHub Deployments API'
                : 'Select a repository in the filter below to sync GitHub deployments'
            }
            className="inline-flex items-center gap-1.5 rounded border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:border-border-strong disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {syncMutation.isPending ? 'Syncing...' : 'Sync GitHub'}
          </button>
          <button
            type="button"
            disabled={repositories.length === 0}
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded bg-accent-container px-3 py-1.5 text-xs font-medium text-white hover:bg-accent hover:text-bg-crust disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Deployment
          </button>
        </div>
      </div>

      {/* Summary Strip + Quick Status Pills */}
      <section className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="flex items-baseline justify-between rounded border border-border-subtle bg-bg-mantle px-4 py-2.5">
            <span className="text-xs font-medium text-text-secondary">Total</span>
            <span className="font-display text-2xl font-semibold tabular-nums text-text-primary">
              {summary.total}
            </span>
          </div>
          <div className="flex items-baseline justify-between rounded border border-border-subtle bg-bg-mantle px-4 py-2.5">
            <span className="text-xs font-medium text-status-success">Successful</span>
            <span className="font-display text-2xl font-semibold tabular-nums text-text-primary">
              {summary.successful}
            </span>
          </div>
          <div className="flex items-baseline justify-between rounded border border-border-subtle bg-bg-mantle px-4 py-2.5">
            <span className="text-xs font-medium text-status-warning">Pending</span>
            <span className="font-display text-2xl font-semibold tabular-nums text-text-primary">
              {summary.pending}
            </span>
          </div>
          <div className="flex items-baseline justify-between rounded border border-border-subtle bg-bg-mantle px-4 py-2.5">
            <span className="text-xs font-medium text-status-danger">Failed</span>
            <span className="font-display text-2xl font-semibold tabular-nums text-text-primary">
              {summary.failed}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded border border-border-subtle bg-bg-mantle p-1 text-xs">
          {[
            { value: '', label: 'All' },
            { value: 'successful', label: 'Successful' },
            { value: 'failed', label: 'Failed' },
            { value: 'pending', label: 'Pending' },
          ].map((pill) => (
            <button
              key={pill.label}
              type="button"
              onClick={() => setStatusFilter(pill.value)}
              className={`rounded px-2.5 py-1 text-[11px] font-medium transition-colors ${
                statusFilter === pill.value
                  ? 'bg-bg-elevated text-text-primary'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </section>

      {/* Filter Bar */}
      <Card className="bg-bg-mantle p-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            value={repoFilter}
            onChange={(e) => setRepoFilter(e.target.value)}
            className="rounded border border-border-subtle bg-bg-crust px-3 py-1.5 text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="">All repositories</option>
            {repositories.map((r) => (
              <option key={r._id} value={r._id}>
                {r.fullName}
              </option>
            ))}
          </select>

          <select
            value={envFilter}
            onChange={(e) => setEnvFilter(e.target.value)}
            className="rounded border border-border-subtle bg-bg-crust px-3 py-1.5 text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="">All environments</option>
            <option value="production">production</option>
            <option value="staging">staging</option>
            <option value="development">development</option>
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by version, commit SHA, or ref..."
              className="w-full rounded border border-border-subtle bg-bg-crust py-1.5 pl-8 pr-3 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {/* Record / Edit Form */}
      {showForm && (
        <Card className="bg-bg-mantle p-5">
          <h2 className="text-sm font-semibold text-text-primary">
            {editingId ? 'Edit Manual Deployment' : 'Record Manual Deployment'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-text-secondary">
                Repository
              </label>
              <select
                required
                disabled={Boolean(editingId)}
                value={form.repositoryId}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, repositoryId: e.target.value }))
                }
                className="w-full rounded border border-border-subtle bg-bg-crust px-3 py-2 text-xs text-text-primary disabled:opacity-60"
              >
                <option value="">Select repository</option>
                {repositories.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-text-secondary">
                Version / Label
              </label>
              <input
                type="text"
                required
                value={form.version}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, version: e.target.value }))
                }
                placeholder="e.g. v1.4.2"
                className="w-full rounded border border-border-subtle bg-bg-crust px-3 py-2 font-mono text-xs text-text-primary"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-text-secondary">
                Commit SHA
              </label>
              <input
                type="text"
                required
                value={form.commitSha}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, commitSha: e.target.value }))
                }
                placeholder="7–40 hex characters"
                className="w-full rounded border border-border-subtle bg-bg-crust px-3 py-2 font-mono text-xs text-text-primary"
              />
              {recentCommits.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) {
                      setForm((prev) => ({ ...prev, commitSha: e.target.value }));
                    }
                  }}
                  className="mt-1.5 w-full rounded border border-border-subtle bg-bg-crust px-2 py-1 font-mono text-[11px] text-text-secondary"
                >
                  <option value="">Pick from recent GitHub commits...</option>
                  {recentCommits.map((c) => (
                    <option key={c.sha} value={c.sha}>
                      {c.sha.slice(0, 7)} — {c.message.split('\n')[0].slice(0, 60)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs text-text-secondary">
                Branch / Ref
              </label>
              <input
                type="text"
                required
                value={form.ref}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, ref: e.target.value }))
                }
                className="w-full rounded border border-border-subtle bg-bg-crust px-3 py-2 font-mono text-xs text-text-primary"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-text-secondary">
                Environment
              </label>
              <select
                value={form.environment}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, environment: e.target.value }))
                }
                className="w-full rounded border border-border-subtle bg-bg-crust px-3 py-2 text-xs text-text-primary"
              >
                <option value="production">production</option>
                <option value="staging">staging</option>
                <option value="development">development</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-text-secondary">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, status: e.target.value }))
                }
                className="w-full rounded border border-border-subtle bg-bg-crust px-3 py-2 text-xs text-text-primary"
              >
                <option value="successful">successful</option>
                <option value="failed">failed</option>
                <option value="pending">pending</option>
                <option value="cancelled">cancelled</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-text-secondary">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                className="w-full rounded border border-border-subtle bg-bg-crust px-3 py-2 text-xs text-text-primary"
              />
            </div>

            <div className="flex justify-end gap-2 sm:col-span-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="rounded border border-border-subtle bg-bg-crust px-3 py-1.5 text-xs font-medium text-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending || updateMutation.isPending}
                className="rounded bg-accent-container px-3.5 py-1.5 text-xs font-medium text-white hover:bg-accent hover:text-bg-crust disabled:opacity-50"
              >
                {editingId ? 'Save Changes' : 'Create Deployment'}
              </button>
            </div>
          </form>
        </Card>
      )}

      {/* Selectable Deployments Table */}
      {isLoading ? (
        <Card className="h-44 animate-pulse bg-bg-mantle/70" />
      ) : deployments.length === 0 ? (
        <EmptyState
          icon={Rocket}
          title="No deployments recorded"
          description="Record a manual deployment with a valid commit SHA or filter by a repository and sync from the GitHub Deployments API."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded border border-border-subtle bg-bg-mantle">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-border-subtle bg-bg-crust text-[11px] uppercase text-text-muted">
                  <th className="w-10 px-3 py-2.5">
                    <span className="sr-only">Compare</span>
                  </th>
                  <th className="px-4 py-2.5 font-medium">Deployment</th>
                  <th className="px-4 py-2.5 font-medium">Repository & Env</th>
                  <th className="px-4 py-2.5 font-medium">Commit</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 font-medium">Source</th>
                  <th className="px-4 py-2.5 font-medium">Notes / Ref</th>
                  <th className="px-4 py-2.5 font-medium">Time</th>
                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-xs">
                {deployments.map((dep) => {
                  const isFocused = focusedDeployment?._id === dep._id;
                  const isChecked = selectedIds.includes(dep._id);
                  return (
                    <tr
                      key={dep._id}
                      aria-selected={isFocused}
                      onClick={() => setFocusedId(dep._id)}
                      className={`cursor-pointer transition-colors ${
                        isFocused ? 'bg-bg-surface' : 'hover:bg-bg-surface/60'
                      }`}
                    >
                      <td
                        className="px-3 py-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelection(dep)}
                          title="Select for comparison"
                          className="h-3.5 w-3.5 accent-accent"
                        />
                      </td>
                      <td className="px-4 py-2.5 font-mono font-medium text-accent">
                        {dep.version}
                      </td>
                      <td className="px-4 py-2.5 text-text-primary">
                        <span>{dep.repositoryId?.fullName}</span>
                        <span className="ml-1.5 font-mono text-[11px] text-text-muted">
                          · {dep.environment}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 font-mono text-status-info">
                        {dep.commitSha.slice(0, 7)}
                      </td>
                      <td className="px-4 py-2.5">
                        <StatusBadge status={dep.status} />
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={dep.source === 'github' ? 'accent' : 'default'}>
                          {dep.source === 'github' ? 'GitHub API' : 'Manual'}
                        </Badge>
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-2.5 text-text-secondary">
                        {dep.notes || dep.ref}
                      </td>
                      <td className="px-4 py-2.5 text-text-muted tabular-nums">
                        {formatRelativeTime(dep.deployedAt)}
                      </td>
                      <td
                        className="px-4 py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {dep.source === 'manual' ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditForm(dep)}
                              title="Edit deployment"
                              className="rounded border border-border-subtle bg-bg-crust p-1 text-text-secondary hover:border-border-strong hover:text-text-primary"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(dep)}
                              title="Delete deployment"
                              className="rounded border border-status-danger/30 bg-status-danger/10 p-1 text-status-danger hover:bg-status-danger/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-text-muted">Synced</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Selected Deployment Breakdown Panel */}
          {focusedDeployment && (
            <section
              aria-label="Selected deployment breakdown"
              className="flex flex-col gap-4 rounded border border-border-subtle bg-bg-mantle p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold text-text-primary">
                    {focusedDeployment.version} · {focusedDeployment.repositoryId?.fullName}
                  </h2>
                  <p className="text-xs text-text-secondary">
                    Environment: <span className="font-mono">{focusedDeployment.environment}</span> · Ref:{' '}
                    <span className="font-mono">{focusedDeployment.ref}</span> · Recorded{' '}
                    {new Date(focusedDeployment.deployedAt).toLocaleString()}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const repoId =
                        focusedDeployment.repositoryId?._id ||
                        focusedDeployment.repositoryId;
                      if (previousDeploymentForFocused) {
                        navigate(
                          `/compare?repoId=${repoId}&baseId=${previousDeploymentForFocused._id}&targetId=${focusedDeployment._id}`
                        );
                      } else {
                        navigate(`/compare?repoId=${repoId}`);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded bg-accent-container px-3 py-1.5 text-xs font-medium text-white hover:bg-accent hover:text-bg-crust"
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                    {previousDeploymentForFocused
                      ? `Compare vs ${previousDeploymentForFocused.version}`
                      : 'Open in Compare'}
                  </button>

                  {rollbackCandidateForFocused && (
                    <button
                      type="button"
                      onClick={() => {
                        const repoId =
                          focusedDeployment.repositoryId?._id ||
                          focusedDeployment.repositoryId;
                        navigate(
                          `/compare?repoId=${repoId}&baseId=${rollbackCandidateForFocused._id}&targetId=${focusedDeployment._id}`
                        );
                      }}
                      className="inline-flex items-center gap-1.5 rounded border border-status-danger/40 bg-status-danger/10 px-3 py-1.5 text-xs font-medium text-status-danger hover:bg-status-danger/20"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Investigate Rollback to {rollbackCandidateForFocused.version}
                    </button>
                  )}
                </div>
              </div>

              {/* 4-Step Deployment Verification Strip */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex items-center gap-2.5 rounded border border-border-subtle bg-bg-crust p-3">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-status-success" />
                  <div>
                    <div className="text-xs font-medium text-text-primary">Commit Verified</div>
                    <div className="font-mono text-[11px] text-text-muted">
                      {focusedDeployment.commitSha.slice(0, 7)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded border border-border-subtle bg-bg-crust p-3">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" />
                  <div>
                    <div className="text-xs font-medium text-text-primary">Deployment Source</div>
                    <div className="font-mono text-[11px] text-text-muted">
                      {focusedDeployment.source === 'github'
                        ? `GitHub #${focusedDeployment.githubDeploymentId}`
                        : 'Manual Record'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 rounded border border-border-subtle bg-bg-crust p-3">
                  <Clock className="h-4 w-4 shrink-0 text-status-info" />
                  <div>
                    <div className="text-xs font-medium text-text-primary">Target Environment</div>
                    <div className="font-mono text-[11px] text-text-muted">
                      {focusedDeployment.environment}
                    </div>
                  </div>
                </div>
                <div
                  className={`flex items-center gap-2.5 rounded border p-3 ${
                    focusedDeployment.status === 'failed'
                      ? 'border-status-danger/50 bg-status-danger/10'
                      : 'border-border-subtle bg-bg-crust'
                  }`}
                >
                  {focusedDeployment.status === 'failed' ? (
                    <XCircle className="h-4 w-4 shrink-0 text-status-danger" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-status-success" />
                  )}
                  <div>
                    <div className="text-xs font-medium text-text-primary">Outcome Status</div>
                    <div className="font-mono text-[11px] text-text-muted">
                      {focusedDeployment.status}
                    </div>
                  </div>
                </div>
              </div>

              {/* 3-Column Context Snapshot */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="flex flex-col gap-1 rounded border border-border-subtle bg-bg-crust p-3.5">
                  <span className="text-[11px] font-medium uppercase text-text-muted">
                    1. Git Commit Reference
                  </span>
                  <span className="font-mono text-xs text-text-primary break-all">
                    {focusedDeployment.commitSha}
                  </span>
                  {focusedDeployment.repositoryId?.githubUrl && (
                    <a
                      href={`${focusedDeployment.repositoryId.githubUrl}/commit/${focusedDeployment.commitSha}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
                    >
                      View commit on GitHub <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>

                <div className="flex flex-col gap-1 rounded border border-border-subtle bg-bg-crust p-3.5">
                  <span className="text-[11px] font-medium uppercase text-text-muted">
                    2. Deployment Notes
                  </span>
                  <span className="text-xs text-text-secondary">
                    {focusedDeployment.notes || 'No deployment notes recorded.'}
                  </span>
                </div>

                <div className="flex flex-col gap-1 rounded border border-border-subtle bg-bg-crust p-3.5">
                  <span className="text-[11px] font-medium uppercase text-text-muted">
                    3. Rollback Candidate
                  </span>
                  {rollbackCandidateForFocused ? (
                    <>
                      <span className="font-mono text-xs text-status-success">
                        {rollbackCandidateForFocused.version} (
                        {rollbackCandidateForFocused.commitSha.slice(0, 7)})
                      </span>
                      <span className="text-[11px] text-text-secondary">
                        Most recent earlier successful release in {focusedDeployment.environment}.
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-text-muted">
                      {focusedDeployment.status === 'failed'
                        ? 'No earlier successful deployment found in this environment.'
                        : 'No rollback needed for current status.'}
                    </span>
                  )}
                </div>
              </div>
            </section>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete deployment ${deleteTarget?.version}?`}
        description="This permanently removes the manually recorded deployment."
        confirmLabel="Delete Deployment"
        destructive
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteMutation.mutate(deleteTarget._id)}
      />
    </div>
  );
}
