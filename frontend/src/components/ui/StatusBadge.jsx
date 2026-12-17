const TONE_MAP = {
  available: 'bg-success-container text-on-success-container',
  available_soon: 'bg-info-container text-on-info-container',
  expiring_soon: 'bg-warning-container text-on-warning-container',
  verified: 'bg-success-container text-on-success-container',
  demo_verified: 'bg-success-container text-on-success-container',
  completed: 'bg-success-container text-on-success-container',
  active: 'bg-success-container text-on-success-container',
  resolved: 'bg-success-container text-on-success-container',
  donation: 'bg-muted-sage text-primary-forest',
  discounted: 'bg-discount-highlight text-on-discount-highlight',
  partially_reserved: 'bg-warning-container text-on-warning-container',
  pending: 'bg-warning-container text-on-warning-container',
  paused: 'bg-warning-container text-on-warning-container',
  under_review: 'bg-warning-container text-on-warning-container',
  open: 'bg-info-container text-on-info-container',
  confirmed: 'bg-info-container text-on-info-container',
  accepted: 'bg-info-container text-on-info-container',
  ready_for_pickup: 'bg-electric-lime/55 text-primary-forest',
  handed_over: 'bg-electric-lime/75 text-primary-forest',
  demo: 'bg-info-container text-on-info-container',
  reserved: 'bg-info-container text-on-info-container',
  en_route: 'bg-info-container text-on-info-container',
  arrived: 'bg-electric-lime/65 text-primary-forest',
  collected: 'bg-success-container text-on-success-container',
  cancelled: 'bg-error-container text-on-error-container',
  rejected: 'bg-error-container text-on-error-container',
  suspended: 'bg-error-container text-on-error-container',
  expired: 'bg-error-container text-on-error-container',
  removed: 'bg-error-container text-on-error-container',
  dismissed: 'bg-surface-container text-on-surface-variant',
  paid: 'bg-success-container text-on-success-container',
  refunded: 'bg-info-container text-on-info-container',
  failed: 'bg-error-container text-on-error-container',
};

export const StatusBadge = ({ status = '', label, icon, tone, className = '' }) => {
  const key = String(status).toLowerCase().trim();
  const palette = tone || TONE_MAP[key] || 'bg-surface-container-low text-on-surface-variant';
  const display =
    label ||
    (key === 'demo_verified'
      ? 'Demo Verified'
      : key === 'demo'
      ? 'DEMO'
      : String(status || '').replace(/_/g, ' '));

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-label-sm capitalize ${palette} ${className}`}
    >
      {icon && (
        <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{display}</span>
    </span>
  );
};

export default StatusBadge;
