import { useEffect } from 'react';

export const Modal = ({ open, onClose, title, subtitle, maxWidth = 'max-w-lg', children, footer }) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-charcoal/50 backdrop-blur-[2px] flex items-center justify-center p-gutter-md overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`bg-surface border border-outline-variant rounded-xl w-full ${maxWidth} p-gutter-lg shadow-md flex flex-col gap-gutter-md max-h-[90vh] overflow-y-auto`}
      >
        <div className="flex items-start justify-between gap-gutter-sm">
          <div>
            {title && <h3 className="font-headline text-title-lg text-on-surface">{title}</h3>}
            {subtitle && <p className="text-body-sm text-on-surface-variant mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>
        <div>{children}</div>
        {footer && <div className="flex justify-end gap-2 pt-2 border-t border-outline-variant">{footer}</div>}
      </div>
    </div>
  );
};

export const Drawer = ({ open, onClose, title, side = 'right', children }) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-charcoal/45 flex"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`bg-surface border-outline-variant w-full max-w-md h-full p-gutter-lg shadow-md flex flex-col gap-gutter-md overflow-y-auto ${
          side === 'right' ? 'ml-auto border-l' : 'mr-auto border-r'
        }`}
      >
        <div className="flex items-center justify-between border-b border-outline-variant pb-3">
          <h3 className="font-headline text-title-lg text-on-surface">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
};

export default Modal;
