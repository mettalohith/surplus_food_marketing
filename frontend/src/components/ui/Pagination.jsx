export const Pagination = ({ page = 1, pages = 1, onPageChange }) => {
  if (!pages || pages <= 1) return null;

  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-gutter-sm pt-gutter-sm">
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        className="px-gutter-md py-2 rounded border border-outline-variant bg-surface font-label text-label-sm text-on-surface hover:bg-surface-container-low disabled:opacity-45"
      >
        Previous
      </button>
      <span className="text-body-sm text-on-surface-variant tabular-nums px-2">
        Page <strong className="text-on-surface">{page}</strong> of {pages}
      </span>
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onPageChange(page + 1)}
        className="px-gutter-md py-2 rounded border border-outline-variant bg-surface font-label text-label-sm text-on-surface hover:bg-surface-container-low disabled:opacity-45"
      >
        Next
      </button>
    </nav>
  );
};

export default Pagination;
