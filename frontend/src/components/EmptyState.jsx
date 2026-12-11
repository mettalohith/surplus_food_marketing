import { Link } from 'react-router-dom';

export const EmptyState = ({
  icon = 'inventory_2',
  title = 'Nothing here yet',
  description = 'No matching items were found.',
  actionLabel,
  actionTo,
  onAction,
}) => (
  <div className="bg-surface border border-outline-variant rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
    <span className="w-12 h-12 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center">
      <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
        {icon}
      </span>
    </span>
    <h3 className="font-headline text-title-lg text-on-surface">{title}</h3>
    <p className="text-body-md text-on-surface-variant max-w-md">{description}</p>
    {actionLabel && actionTo && (
      <Link
        to={actionTo}
        className="mt-gutter-xs bg-primary text-on-primary px-gutter-lg py-2.5 rounded font-label text-label-md hover:bg-on-primary-container transition-colors"
      >
        {actionLabel}
      </Link>
    )}
    {actionLabel && onAction && !actionTo && (
      <button
        type="button"
        onClick={onAction}
        className="mt-gutter-xs bg-primary text-on-primary px-gutter-lg py-2.5 rounded font-label text-label-md hover:bg-on-primary-container transition-colors"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

export default EmptyState;
