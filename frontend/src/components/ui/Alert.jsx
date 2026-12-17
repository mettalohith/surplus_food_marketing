import { useState } from 'react';

const ALERT_STYLES = {
  info: {
    box: 'bg-info-container border-primary/25 text-on-info-container',
    icon: 'info',
  },
  success: {
    box: 'bg-success-container border-primary/30 text-on-success-container',
    icon: 'check_circle',
  },
  warning: {
    box: 'bg-warning-container border-accent text-on-warning-container',
    icon: 'warning',
  },
  error: {
    box: 'bg-error-container border-error text-on-error-container',
    icon: 'error',
  },
};

export const Alert = ({ variant = 'info', title, children, action, className = '' }) => {
  const cfg = ALERT_STYLES[variant] || ALERT_STYLES.info;
  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      className={`border rounded-lg p-gutter-md flex flex-wrap items-start justify-between gap-gutter-sm ${cfg.box} ${className}`}
    >
      <div className="flex items-start gap-gutter-sm min-w-0">
        <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
          {cfg.icon}
        </span>
        <div className="text-body-sm">
          {title && <p className="font-label text-label-md mb-0.5">{title}</p>}
          <div>{children}</div>
        </div>
      </div>
      {action}
    </div>
  );
};

export const Accordion = ({ items = [] }) => {
  const [openIdx, setOpenIdx] = useState(0);
  return (
    <div className="divide-y divide-outline-variant border border-outline-variant rounded-xl bg-surface overflow-hidden shadow-sm">
      {items.map((item, idx) => {
        const isOpen = openIdx === idx;
        return (
          <div key={item.q}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenIdx(isOpen ? -1 : idx)}
              className="w-full px-gutter-lg py-gutter-md text-left flex items-center justify-between gap-gutter-md hover:bg-surface-container-low transition-colors"
            >
              <span className="font-headline text-title-md text-on-surface">{item.q}</span>
              <span
                className={`material-symbols-outlined text-primary transition-transform duration-200 shrink-0 ${
                  isOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              >
                expand_more
              </span>
            </button>
            {isOpen && (
              <div className="px-gutter-lg pb-gutter-md text-body-md text-on-surface-variant leading-relaxed">
                {item.a}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
