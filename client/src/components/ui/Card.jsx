import { cn } from '@/lib/utils';

export function Card({ children, className }) {
  return (
    <div
      className={cn(
        'rounded-md border border-border-subtle bg-bg-surface',
        className
      )}
    >
      {children}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }) {
  const Icon = icon;
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border-strong bg-bg-surface/40 px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-border-subtle bg-bg-mantle text-text-muted">
          <Icon className="h-5 w-5" />
        </div>
      )}
      <h3 className="text-sm font-medium text-text-primary">{title}</h3>
      {description && (
        <p className="mt-1 max-w-md text-xs text-text-secondary">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
