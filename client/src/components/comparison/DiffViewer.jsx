import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FileWarning } from 'lucide-react';
import { Diff, Hunk, parseDiff } from 'react-diff-view';
import 'react-diff-view/style/index.css';
import { Badge } from '@/components/ui/Badge';

function buildUnifiedDiffText(file) {
  if (!file.patch) return null;
  const oldPath = file.previousFilename || file.filename;
  const newPath = file.filename;
  return [
    `diff --git a/${oldPath} b/${newPath}`,
    `--- a/${oldPath}`,
    `+++ b/${newPath}`,
    file.patch,
  ].join('\n');
}

const STATUS_BADGE = {
  added: 'success',
  removed: 'danger',
  modified: 'accent',
  renamed: 'info',
};

export function DiffViewer({ file, viewType = 'unified', defaultExpanded = true }) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const parsedFile = useMemo(() => {
    const rawDiff = buildUnifiedDiffText(file);
    if (!rawDiff) return null;
    try {
      const files = parseDiff(rawDiff);
      return files[0] || null;
    } catch {
      return null;
    }
  }, [file]);

  return (
    <div className="rounded-md border border-border-subtle bg-bg-surface overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full items-center justify-between gap-3 border-b border-border-subtle bg-bg-mantle px-4 py-2.5 text-left hover:bg-bg-elevated/60"
      >
        <div className="flex min-w-0 items-center gap-2">
          {expanded ? (
            <ChevronDown className="h-4 w-4 shrink-0 text-text-muted" />
          ) : (
            <ChevronRight className="h-4 w-4 shrink-0 text-text-muted" />
          )}
          <span className="truncate font-mono text-xs font-medium text-text-primary">
            {file.previousFilename
              ? `${file.previousFilename} → ${file.filename}`
              : file.filename}
          </span>
          <Badge variant={STATUS_BADGE[file.status] || 'default'}>
            {file.status}
          </Badge>
          {file.isPatchTruncated && (
            <Badge variant="warning">Truncated</Badge>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 font-mono text-xs">
          <span className="text-status-success">+{file.additions}</span>
          <span className="text-status-danger">-{file.deletions}</span>
        </div>
      </button>

      {expanded && (
        <div className="overflow-x-auto bg-bg-crust/40 text-xs">
          {!file.patch ? (
            <div className="flex items-center gap-2 px-4 py-6 text-xs text-text-muted">
              <FileWarning className="h-4 w-4 shrink-0" />
              <span>
                Patch unavailable (binary file, large diff, or omitted by GitHub API).
              </span>
            </div>
          ) : parsedFile && parsedFile.hunks?.length > 0 ? (
            <div className="deploydiff-diff-wrapper font-mono text-xs">
              <Diff
                viewType={viewType}
                diffType={parsedFile.type}
                hunks={parsedFile.hunks}
              >
                {(hunks) =>
                  hunks.map((hunk) => <Hunk key={hunk.content} hunk={hunk} />)
                }
              </Diff>
            </div>
          ) : (
            <pre className="whitespace-pre-wrap p-4 font-mono text-xs text-text-secondary">
              {file.patch}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
