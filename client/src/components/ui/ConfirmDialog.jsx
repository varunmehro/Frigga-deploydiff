export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-md border border-border-strong bg-bg-surface p-5"
      >
        <h2 className="text-sm font-semibold text-text-primary">{title}</h2>
        {description && (
          <p className="mt-2 text-xs leading-relaxed text-text-secondary">
            {description}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={onCancel}
            className="rounded-md border border-border-subtle bg-bg-mantle px-3 py-1.5 text-xs font-medium text-text-secondary hover:border-border-strong hover:text-text-primary disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onConfirm}
            className={
              destructive
                ? 'rounded-md bg-status-danger px-3 py-1.5 text-xs font-medium text-bg-crust hover:opacity-90 disabled:opacity-50'
                : 'rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-bg-crust hover:opacity-90 disabled:opacity-50'
            }
          >
            {loading ? 'Working...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
