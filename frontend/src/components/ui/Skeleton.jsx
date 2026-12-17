export const Skeleton = ({ className = 'h-4 w-full' }) => (
  <div className={`animate-pulse rounded bg-surface-container/70 ${className}`} aria-hidden="true" />
);

export const CardSkeleton = ({ count = 3 }) => (
  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-lg" aria-busy="true">
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm p-gutter-md flex flex-col gap-3"
      >
        <Skeleton className="h-40 w-full rounded" />
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <div className="flex justify-between pt-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-24" />
        </div>
        <Skeleton className="h-10 w-full rounded" />
      </div>
    ))}
  </div>
);

export const TableSkeleton = ({ rows = 5 }) => (
  <div className="bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-3" aria-busy="true">
    <Skeleton className="h-9 w-full" />
    {Array.from({ length: rows }).map((_, i) => (
      <Skeleton key={i} className="h-12 w-full" />
    ))}
  </div>
);

export const DashboardSkeleton = () => (
  <div className="flex flex-col gap-gutter-lg" aria-busy="true">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="bg-surface border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-3 w-28" />
        </div>
      ))}
    </div>
    <TableSkeleton rows={4} />
  </div>
);
