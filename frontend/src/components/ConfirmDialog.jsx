export const ConfirmDialog = ({
  open,
  title = 'Confirm Action',
  message = 'Are you sure you want to continue?',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
  children,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-gutter-md"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-surface border border-outline-variant rounded-xl max-w-md w-full p-gutter-lg shadow-lg flex flex-col gap-gutter-md">
        <div className="flex items-start justify-between gap-gutter-sm">
          <h3 className="font-headline text-title-lg text-on-surface">{title}</h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="text-on-surface-variant hover:text-on-surface"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <p className="text-body-md text-on-surface-variant">{message}</p>
        {children}
        <div className="flex justify-end gap-gutter-sm pt-gutter-xs">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="px-gutter-md py-2 rounded border border-outline-variant font-label text-label-md text-on-surface hover:bg-surface-container"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`px-gutter-md py-2 rounded font-label text-label-md text-on-primary disabled:opacity-60 ${
              destructive
                ? 'bg-error hover:bg-red-700'
                : 'bg-primary hover:bg-on-primary-container'
            }`}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
