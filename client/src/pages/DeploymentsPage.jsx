import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Edit3,
  GitCompare,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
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

export function DeploymentsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [repoFilter, setRepoFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);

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

  const createMutation = useMutation({
    mutationFn: deploymentsApi.create,
    onSuccess: () => {
      toast.success('Deployment recorded');
      setShowForm(false);
      setForm(EMPTY_FORM);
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-primary">
            Deployments
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Track GitHub Deployments API records and manually recorded releases.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.length === 2 && (
            <button
              type="button"
              onClick={handleCompareSelected}
              className="inline-flex items-center gap-1.5 rounded-md border border-accent/40 bg-accent/15 px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/25"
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
                : 'Filter by a repository first to sync GitHub deployments'
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-border-subtle bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:border-border-strong disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {syncMutation.isPending ? 'Syncing...' : 'Sync GitHub'}
          </button>
          <button
            type="button"
            disabled={repositories.length === 0}
            onClick={openCreateForm}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-bg-crust hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Deployment
          </button>
        </div>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            value={repoFilter}
            onChange={(e) => setRepoFilter(e.target.value)}
            className="rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 text-xs text-text-primary focus:border-accent focus:outline-none"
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
            className="rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="">All environments</option>
            <option value="production">production</option>
            <option value="staging">staging</option>
            <option value="development">development</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="">All statuses</option>
            <option value="successful">successful</option>
            <option value="failed">failed</option>
            <option value="pending">pending</option>
            <option value="cancelled">cancelled</option>
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search version or commit SHA..."
              className="w-full rounded-md border border-border-subtle bg-bg-mantle py-2 pl-8 pr-3 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {showForm && (
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-text-primary">
            {editingId ? 'Edit Manual Deployment' : 'Record Manual Deployment'}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs text-text-secondary mb-1">
                Repository
              </label>
              <select
                required
                disabled={Boolean(editingId)}
                value={form.repositoryId}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, repositoryId: e.target.value }))
                }
                className="w-full rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 text-xs text-text-primary disabled:opacity-60"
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
              <label className="block text-xs text-text-secondary mb-1">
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
                className="w-full rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 font-mono text-xs text-text-primary"
              />
            </div>

            <div>
              <label className="block text-xs text-text-secondary mb-1">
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
                className="w-full rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 font-mono text-xs text-text-primary"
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
              <label className="block text-xs text-text-secondary mb-1">
                Branch / Ref
              </label>
              <input
                type="text"
                required
                value={form.ref}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, ref: e.target.value }))
                }
                className="w-full rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 font-mono text-xs text-text-primary"
              />
            </div>

            <div>
              <label className="block text-xs text-text-secondary mb-1">
                Environment
              </label>
              <select
                value={form.environment}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, environment: e.target.value }))
                }
                className="w-full rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 text-xs text-text-primary"
              >
                <option value="production">production</option>
                <option value="staging">staging</option>
                <option value="development">development</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-text-secondary mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, status: e.target.value }))
                }
                className="w-full rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 text-xs text-text-primary"
              >
                <option value="successful">successful</option>
                <option value="failed">failed</option>
                <option value="pending">pending</option>
                <option value="cancelled">cancelled</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs text-text-secondary mb-1">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, notes: e.target.value }))
                }
                className="w-full rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 text-xs text-text-primary"
              />
            </div>

            <div className="sm:col-span-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingId(null);
                }}
                className="rounded-md border border-border-subtle bg-bg-mantle px-3 py-1.5 text-xs font-medium text-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending || updateMutation.isPending}
                className="rounded-md bg-accent px-3.5 py-1.5 text-xs font-medium text-bg-crust hover:opacity-90 disabled:opacity-50"
              >
                {editingId ? 'Save Changes' : 'Create Deployment'}
              </button>
            </div>
          </form>
        </Card>
      )}

      {isLoading ? (
        <Card className="h-40 animate-pulse bg-bg-surface/60" />
      ) : deployments.length === 0 ? (
        <EmptyState
          icon={Rocket}
          title="No deployments recorded"
          description="Record a manual deployment with a valid commit SHA or select a repository and sync from the GitHub Deployments API."
        />
      ) : (
        <div className="space-y-2.5">
          {deployments.map((dep) => {
            const isSelected = selectedIds.includes(dep._id);
            return (
              <Card
                key={dep._id}
                className={`p-4 ${isSelected ? 'border-accent' : ''}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelection(dep)}
                      title="Select for comparison"
                      className="mt-1 h-4 w-4 accent-accent"
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-text-primary">
                          {dep.version}
                        </span>
                        <StatusBadge status={dep.status} />
                        <Badge variant="info">{dep.environment}</Badge>
                        <Badge variant={dep.source === 'github' ? 'accent' : 'default'}>
                          {dep.source === 'github' ? 'GitHub API' : 'Manual'}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-text-muted">
                        <span>{dep.repositoryId?.fullName}</span>
                        <span>SHA: {dep.commitSha.slice(0, 7)}</span>
                        <span>Ref: {dep.ref}</span>
                        <span>{new Date(dep.deployedAt).toLocaleString()}</span>
                      </div>
                      {dep.notes && (
                        <p className="text-xs text-text-secondary">{dep.notes}</p>
                      )}
                    </div>
                  </div>

                  {dep.source === 'manual' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditForm(dep)}
                        className="inline-flex items-center gap-1 rounded border border-border-subtle bg-bg-mantle px-2.5 py-1 text-xs text-text-secondary hover:border-border-strong hover:text-text-primary"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(dep)}
                        className="inline-flex items-center gap-1 rounded border border-status-danger/30 bg-status-danger/10 px-2.5 py-1 text-xs text-status-danger hover:bg-status-danger/20"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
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
