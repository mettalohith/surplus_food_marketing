import { createContext, useCallback, useContext, useState } from 'react';

const ToastContext = createContext(null);

const STYLE_MAP = {
  success: 'bg-success-container text-on-success-container border-primary',
  error: 'bg-error-container text-on-error-container border-error',
  warning: 'bg-warning-container text-on-warning-container border-accent',
  info: 'bg-info-container text-on-info-container border-info',
};

const ICON_MAP = {
  success: 'check_circle',
  error: 'error',
  warning: 'warning',
  info: 'info',
};

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'info', durationMs = 4000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      if (durationMs > 0) {
        setTimeout(() => removeToast(id), durationMs);
      }
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, removeToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 lg:bottom-6 right-4 z-50 flex flex-col gap-gutter-sm max-w-sm w-full pointer-events-none px-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="alert"
            className={`pointer-events-auto border rounded-lg px-gutter-md py-3 shadow-md flex items-start gap-gutter-sm ${
              STYLE_MAP[toast.type] || STYLE_MAP.info
            }`}
          >
            <span className="material-symbols-outlined text-title-md shrink-0 mt-0.5" aria-hidden="true">
              {ICON_MAP[toast.type] || 'info'}
            </span>
            <span className="text-body-sm font-medium flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              aria-label="Dismiss notification"
              className="opacity-70 hover:opacity-100"
            >
              <span className="material-symbols-outlined text-title-sm">close</span>
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
};
