import { useQuery } from '@tanstack/react-query';
import { healthApi } from '@/services/api';

export function SettingsPage() {
  const { data: health, isLoading, isError } = useQuery({
    queryKey: ['health'],
    queryFn: healthApi.check,
    retry: 1,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text-primary">
          Settings
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Workspace status and local evaluation mode configuration.
        </p>
      </div>

      <div className="rounded-md border border-border-subtle bg-bg-surface p-5 space-y-3">
        <h2 className="text-sm font-medium text-text-primary">System Health</h2>
        {isLoading && <p className="text-xs text-text-muted">Loading...</p>}
        {isError && (
          <p className="text-xs text-status-danger">
            Unable to reach backend /api/health endpoint.
          </p>
        )}
        {health && (
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div className="rounded border border-border-subtle bg-bg-mantle p-3">
              <dt className="text-text-muted">Service</dt>
              <dd className="mt-1 font-mono text-text-primary">{health.service}</dd>
            </div>
            <div className="rounded border border-border-subtle bg-bg-mantle p-3">
              <dt className="text-text-muted">Database Status</dt>
              <dd className="mt-1 font-mono text-text-primary">{health.database}</dd>
            </div>
            <div className="rounded border border-border-subtle bg-bg-mantle p-3">
              <dt className="text-text-muted">GitHub Token Configured</dt>
              <dd className="mt-1 font-mono text-text-primary">
                {health.githubTokenConfigured ? 'Yes' : 'No (unauthenticated rate limit)'}
              </dd>
            </div>
            <div className="rounded border border-border-subtle bg-bg-mantle p-3">
              <dt className="text-text-muted">Workspace Mode</dt>
              <dd className="mt-1 font-mono text-text-primary">
                Single-user local evaluation
              </dd>
            </div>
          </dl>
        )}
      </div>
    </div>
  );
}
