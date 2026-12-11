export const ErrorBanner = ({ message, onRetry }) => {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="bg-error-container border border-error text-on-error-container rounded-lg p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm"
    >
      <div className="flex items-center gap-gutter-sm">
        <span className="material-symbols-outlined text-error text-title-lg" aria-hidden="true">
          error
        </span>
        <span className="text-body-md font-medium">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-gutter-md py-1.5 rounded bg-surface border border-error text-error font-label text-label-sm hover:bg-error hover:text-on-error transition-colors"
        >
          Retry
        </button>
      )}
    </div>
  );
};

export default ErrorBanner;
