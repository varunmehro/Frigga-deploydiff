import { cn } from '@/lib/utils';

const VARIANT_STYLES = {
  default: 'border-border-subtle bg-bg-mantle text-text-secondary',
  accent: 'border-accent/30 bg-accent/10 text-accent',
  success: 'border-status-success/30 bg-status-success/10 text-status-success',
  danger: 'border-status-danger/30 bg-status-danger/10 text-status-danger',
  warning: 'border-status-warning/30 bg-status-warning/10 text-status-warning',
  info: 'border-status-info/30 bg-status-info/10 text-status-info',
};

export function Badge({ children, variant = 'default', className }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium',
        VARIANT_STYLES[variant] || VARIANT_STYLES.default,
        className
      )}
    >
      {children}
    </span>
  );
}
