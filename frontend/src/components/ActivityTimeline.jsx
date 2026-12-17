import StatusBadge from './ui/StatusBadge';
import LoadingSpinner from './LoadingSpinner';
import { formatDateTime } from '../utils/formatters';

export const ActivityTimeline = ({
  items = [],
  loading = false,
  title = 'Activity Timeline',
  emptyMessage = 'No timestamped activities recorded yet.',
}) => {
  if (loading) {
    return <LoadingSpinner label="Loading activity timeline..." />;
  }

  return (
    <div className="flex flex-col gap-gutter-sm">
      {title && <h3 className="font-headline text-title-md text-on-surface">{title}</h3>}
      {items.length === 0 ? (
        <p className="text-body-sm text-on-surface-variant">{emptyMessage}</p>
      ) : (
        <ol className="relative border-l-2 border-outline-variant ml-2 pl-4 flex flex-col gap-3">
          {items.map((item, idx) => {
            const ts = item.createdAt || item.timestamp;
            const label =
              item.title ||
              String(item.action || 'event')
                .replace(/\./g, ' • ')
                .replace(/_/g, ' ');
            const desc = item.description || item.detail || item.summary || '';
            return (
              <li key={item._id || `${ts || 'ev'}-${idx}`} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[22px] top-1.5 w-2.5 h-2.5 rounded-full bg-primary border-2 border-surface"
                />
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-label text-label-md text-on-surface capitalize">
                    {label}
                  </span>
                  <span className="text-label-sm text-on-surface-variant tabular-nums">
                    {formatDateTime(ts)}
                  </span>
                </div>
                {desc && <p className="text-body-sm text-on-surface-variant mt-0.5">{desc}</p>}
                {(item.previousStatus || item.newStatus || item.actorRole) && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-1 text-label-sm">
                    {item.actorRole && (
                      <span className="px-2 py-0.5 rounded bg-surface-container text-on-surface-variant capitalize">
                        {item.actorRole}
                      </span>
                    )}
                    {item.previousStatus && (
                      <>
                        <StatusBadge status={item.previousStatus} />
                        <span className="text-on-surface-variant">→</span>
                      </>
                    )}
                    {item.newStatus && <StatusBadge status={item.newStatus} />}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
};

export default ActivityTimeline;
