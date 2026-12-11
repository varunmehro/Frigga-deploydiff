import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ExternalLink,
  FolderGit2,
  GitBranch,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Card, EmptyState } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { repositoriesApi } from '@/services/api';

export function RepositoriesPage() {
  const [repoUrl, setRepoUrl] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [inspectRepoId, setInspectRepoId] = useState(null);

  const queryClient = useQueryClient();

  const { data: repositories = [], isLoading, isError, error } = useQuery({
    queryKey: ['repositories'],
    queryFn: repositoriesApi.list,
  });

  const { data: branches = [], isLoading: branchesLoading } = useQuery({
    queryKey: ['repositories', inspectRepoId, 'branches'],
    queryFn: () => repositoriesApi.branches(inspectRepoId),
    enabled: Boolean(inspectRepoId),
  });

  const { data: commits = [], isLoading: commitsLoading } = useQuery({
    queryKey: ['repositories', inspectRepoId, 'commits'],
    queryFn: () => repositoriesApi.commits(inspectRepoId, { perPage: 10 }),
    enabled: Boolean(inspectRepoId),
  });

  const importMutation = useMutation({
    mutationFn: repositoriesApi.create,
    onSuccess: (created) => {
      toast.success(`Imported ${created.fullName}`);
      setRepoUrl('');
      queryClient.invalidateQueries({ queryKey: ['repositories'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const syncMutation = useMutation({
    mutationFn: repositoriesApi.sync,
    onSuccess: (updated) => {
      toast.success(`Synced metadata for ${updated.fullName}`);
      queryClient.invalidateQueries({ queryKey: ['repositories'] });
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: repositoriesApi.remove,
    onSuccess: (result) => {
      toast.success(
        `Removed repository (${result.deletedDeploymentsCount} deployments, ${result.deletedComparisonsCount} reports cleaned up)`
      );
      if (inspectRepoId === deleteTarget?._id) {
        setInspectRepoId(null);
      }
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['repositories'] });
      queryClient.invalidateQueries({ queryKey: ['deployments'] });
      queryClient.invalidateQueries({ queryKey: ['comparisons'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const handleImport = (e) => {
    e.preventDefault();
    if (!repoUrl.trim()) return;
    importMutation.mutate(repoUrl.trim());
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text-primary">
          Repositories
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Import public GitHub repositories to track deployments and compare commits.
        </p>
      </div>

      <Card className="p-4">
        <form onSubmit={handleImport} className="flex flex-wrap items-center gap-3">
          <input
            type="url"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            placeholder="https://github.com/owner/repository"
            required
            className="min-w-[260px] flex-1 rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={importMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-bg-crust hover:opacity-90 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {importMutation.isPending ? 'Importing...' : 'Import Repository'}
          </button>
        </form>
      </Card>

      {isError && (
        <Card className="border-status-danger/40 p-4 text-xs text-status-danger">
          {error?.message || 'Failed to load repositories.'}
        </Card>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Card key={i} className="h-24 animate-pulse bg-bg-surface/60" />
          ))}
        </div>
      ) : repositories.length === 0 ? (
        <EmptyState
          icon={FolderGit2}
          title="No connected repositories"
          description="Paste any public GitHub URL above (for example, https://github.com/expressjs/express) to import its metadata, branches, and commits."
        />
      ) : (
        <div className="space-y-3">
          {repositories.map((repo) => (
            <Card key={repo._id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-text-primary">
                      {repo.fullName}
                    </span>
                    <Badge variant="accent">{repo.language || 'Unknown'}</Badge>
                    <Badge>
                      <GitBranch className="h-3 w-3" />
                      {repo.defaultBranch}
                    </Badge>
                    {repo.latestDeploymentStatus && (
                      <StatusBadge status={repo.latestDeploymentStatus} />
                    )}
                  </div>
                  {repo.description && (
                    <p className="text-xs text-text-secondary">{repo.description}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-text-muted font-mono">
                    <span>Deployments: {repo.deploymentCount ?? 0}</span>
                    <span>
                      Last synced:{' '}
                      {repo.lastSyncedAt
                        ? new Date(repo.lastSyncedAt).toLocaleString()
                        : 'Never'}
                    </span>
                    <a
                      href={repo.githubUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-accent hover:underline"
                    >
                      GitHub <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setInspectRepoId(inspectRepoId === repo._id ? null : repo._id)
                    }
                    className="rounded-md border border-border-subtle bg-bg-mantle px-2.5 py-1.5 text-xs font-medium text-text-secondary hover:border-border-strong hover:text-text-primary"
                  >
                    {inspectRepoId === repo._id ? 'Hide Git Info' : 'Branches & Commits'}
                  </button>
                  <button
                    type="button"
                    disabled={syncMutation.isPending}
                    onClick={() => syncMutation.mutate(repo._id)}
                    title="Refresh repository metadata"
                    className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-bg-mantle px-2.5 py-1.5 text-xs font-medium text-text-secondary hover:border-border-strong hover:text-text-primary disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(repo)}
                    title="Remove repository"
                    className="inline-flex items-center gap-1 rounded-md border border-status-danger/30 bg-status-danger/10 px-2.5 py-1.5 text-xs font-medium text-status-danger hover:bg-status-danger/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </div>

              {inspectRepoId === repo._id && (
                <div className="mt-4 grid grid-cols-1 gap-4 border-t border-border-subtle pt-4 lg:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-medium text-text-primary">Branches</h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {branchesLoading ? (
                        <span className="text-xs text-text-muted">Loading branches...</span>
                      ) : (
                        branches.map((b) => (
                          <Badge key={b.name} className="font-mono">
                            {b.name}
                          </Badge>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-xs font-medium text-text-primary">
                      Recent Commits
                    </h3>
                    <div className="mt-2 space-y-1.5">
                      {commitsLoading ? (
                        <span className="text-xs text-text-muted">Loading commits...</span>
                      ) : (
                        commits.slice(0, 5).map((c) => (
                          <div
                            key={c.sha}
                            className="flex items-center justify-between gap-2 rounded border border-border-subtle bg-bg-mantle px-2.5 py-1.5 text-xs"
                          >
                            <span className="truncate text-text-secondary">
                              {c.message.split('\n')[0]}
                            </span>
                            <span className="shrink-0 font-mono text-[11px] text-accent">
                              {c.sha.slice(0, 7)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Remove ${deleteTarget?.fullName}?`}
        description="This will remove the repository and permanently delete all associated deployments and saved comparison reports."
        confirmLabel="Remove Repository"
        destructive
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteMutation.mutate(deleteTarget._id)}
      />
    </div>
  );
}
