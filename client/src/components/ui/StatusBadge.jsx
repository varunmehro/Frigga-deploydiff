import { Badge } from './Badge';

export function StatusBadge({ status }) {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'successful') {
    return <Badge variant="success">Successful</Badge>;
  }
  if (normalized === 'failed') {
    return <Badge variant="danger">Failed</Badge>;
  }
  if (normalized === 'pending') {
    return <Badge variant="warning">Pending</Badge>;
  }
  if (normalized === 'cancelled') {
    return <Badge variant="default">Cancelled</Badge>;
  }
  return <Badge variant="default">{status || 'Unknown'}</Badge>;
}

export function RiskBadge({ level, score }) {
  const normalized = String(level || '').toLowerCase();
  const label =
    score !== undefined
      ? `${normalized.toUpperCase()} (${score}/100)`
      : normalized.toUpperCase();

  if (normalized === 'high') {
    return <Badge variant="danger">{label}</Badge>;
  }
  if (normalized === 'medium') {
    return <Badge variant="warning">{label}</Badge>;
  }
  return <Badge variant="success">{label}</Badge>;
}
