import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ExternalLink, FileText, Search, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Card, EmptyState } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { RiskBadge } from '@/components/ui/StatusBadge';
import { comparisonsApi } from '@/services/api';

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function reportToMarkdown(report) {
  return [
    `# DeployDiff Analysis Report`,
    ``,
    `- **Repository:** ${report.repositoryId?.fullName || 'N/A'}`,
    `- **Base Commit:** \`${report.baseCommitSha}\``,
    `- **Target Commit:** \`${report.targetCommitSha}\``,
    `- **Risk Score:** ${report.riskScore}/100 (${report.riskLevel.toUpperCase()})`,
    `- **Analyzed At:** ${new Date(report.createdAt).toISOString()}`,
    ``,
    `## Summary`,
    `- Commits: ${report.summary?.totalCommits ?? 0}`,
    `- Changed Files: ${report.summary?.changedFilesCount ?? 0}`,
    `- Additions / Deletions: +${report.summary?.totalAdditions ?? 0} / -${report.summary?.totalDeletions ?? 0}`,
    ``,
    `## Triggered Risk Rules`,
    ...(report.riskReasons?.length
      ? report.riskReasons.map(
          (r) => `- **${r.title}** (+${r.points} pts): ${r.reason} — *${r.recommendation}*`
        )
      : ['- None']),
    ``,
    `## Potential Rollback Candidate`,
    report.rollbackCandidate
      ? `- **${report.rollbackCandidate.version}** (\`${report.rollbackCandidate.commitSha}\`): ${report.rollbackCandidate.reason}`
      : '- Not applicable',
  ].join('\n');
}

export function ReportsPage() {
  const queryClient = useQueryClient();
  const [riskLevel, setRiskLevel] = useState('');
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ['comparisons', riskLevel, search],
    queryFn: () => comparisonsApi.list({ riskLevel, search }),
  });

  const deleteMutation = useMutation({
    mutationFn: comparisonsApi.remove,
    onSuccess: () => {
      toast.success('Report deleted');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['comparisons'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => toast.error(err.message),
  });

  const handleExport = async (report, format) => {
    try {
      const fullReport = await comparisonsApi.get(report._id);
      if (format === 'json') {
        downloadFile(
          `deploydiff-report-${report._id}.json`,
          JSON.stringify(fullReport, null, 2),
          'application/json'
        );
      } else {
        downloadFile(
          `deploydiff-report-${report._id}.md`,
          reportToMarkdown(fullReport),
          'text/markdown'
        );
      }
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-text-primary">
          Analysis Reports
        </h1>
        <p className="mt-1 text-sm text-text-secondary">
          Review, reopen, and export saved deployment comparison reports.
        </p>
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by commit SHA..."
              className="w-full rounded-md border border-border-subtle bg-bg-mantle py-2 pl-8 pr-3 font-mono text-xs text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
            />
          </div>

          <select
            value={riskLevel}
            onChange={(e) => setRiskLevel(e.target.value)}
            className="rounded-md border border-border-subtle bg-bg-mantle px-3 py-2 text-xs text-text-primary focus:border-accent focus:outline-none"
          >
            <option value="">All risk levels</option>
            <option value="high">High risk (60–100)</option>
            <option value="medium">Medium risk (30–59)</option>
            <option value="low">Low risk (0–29)</option>
          </select>
        </div>
      </Card>

      {isLoading ? (
        <Card className="h-40 animate-pulse bg-bg-surface/60" />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No saved analysis reports"
          description="Run a comparison on the Compare page and click Save Report to persist it here."
        />
      ) : (
        <div className="space-y-3">
          {reports.map((report) => (
            <Card key={report._id} className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-text-primary">
                      {report.repositoryId?.fullName}
                    </span>
                    <RiskBadge level={report.riskLevel} score={report.riskScore} />
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-text-muted">
                    <span>
                      {report.baseDeploymentId?.version || report.baseCommitSha.slice(0, 7)} →{' '}
                      {report.targetDeploymentId?.version ||
                        report.targetCommitSha.slice(0, 7)}
                    </span>
                    <span>{report.summary?.changedFilesCount ?? 0} files</span>
                    <span>{new Date(report.createdAt).toLocaleString()}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/compare?reportId=${report._id}`}
                    className="inline-flex items-center gap-1 rounded border border-border-subtle bg-bg-mantle px-2.5 py-1.5 text-xs text-accent hover:border-border-strong"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Reopen
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleExport(report, 'json')}
                    className="inline-flex items-center gap-1 rounded border border-border-subtle bg-bg-mantle px-2.5 py-1.5 text-xs text-text-secondary hover:border-border-strong hover:text-text-primary"
                  >
                    <Download className="h-3 w-3" />
                    JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport(report, 'md')}
                    className="inline-flex items-center gap-1 rounded border border-border-subtle bg-bg-mantle px-2.5 py-1.5 text-xs text-text-secondary hover:border-border-strong hover:text-text-primary"
                  >
                    <Download className="h-3 w-3" />
                    Markdown
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(report)}
                    className="inline-flex items-center gap-1 rounded border border-status-danger/30 bg-status-danger/10 px-2.5 py-1.5 text-xs text-status-danger hover:bg-status-danger/20"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete saved comparison report?"
        description="This permanently removes the analysis report from MongoDB."
        confirmLabel="Delete Report"
        destructive
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => deleteMutation.mutate(deleteTarget._id)}
      />
    </div>
  );
}
