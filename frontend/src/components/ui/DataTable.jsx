import { useMemo, useState } from 'react';

export const DataTable = ({
  columns = [],
  data = [],
  keyField = '_id',
  emptyText = 'No records found.',
  mobileRender,
}) => {
  const [sortKey, setSortKey] = useState('');
  const [sortDir, setSortDir] = useState('asc');

  const sortedData = useMemo(() => {
    if (!sortKey) return data;
    const col = columns.find((c) => c.key === sortKey);
    const getVal = col?.sortValue || ((row) => row[sortKey]);
    return [...data].sort((a, b) => {
      const va = getVal(a);
      const vb = getVal(b);
      if (va === vb) return 0;
      if (va === undefined || va === null) return 1;
      if (vb === undefined || vb === null) return -1;
      const cmp =
        typeof va === 'number' && typeof vb === 'number'
          ? va - vb
          : String(va).localeCompare(String(vb));
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [data, columns, sortKey, sortDir]);

  const toggleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  if (!data.length) {
    return (
      <div className="bg-surface border border-outline-variant rounded-lg p-gutter-lg text-center text-body-sm text-on-surface-variant">
        {emptyText}
      </div>
    );
  }

  return (
    <>
      {/* Desktop Table */}
      <div className="hidden md:block bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-surface-container-low border-b border-outline-variant">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-gutter-md py-3 font-label text-label-md text-on-surface-variant ${
                      col.className || ''
                    }`}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-on-surface"
                      >
                        <span>{col.label}</span>
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          {sortKey === col.key
                            ? sortDir === 'asc'
                              ? 'arrow_upward'
                              : 'arrow_downward'
                            : 'unfold_more'}
                        </span>
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant text-body-sm">
              {sortedData.map((row, idx) => (
                <tr key={row[keyField] || idx} className="hover:bg-surface-container-low/45 transition-colors">
                  {columns.map((col) => (
                    <td key={col.key} className={`px-gutter-md py-3.5 ${col.cellClassName || ''}`}>
                      {col.render ? col.render(row) : row[col.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mobile Card Alternative */}
      <div className="md:hidden flex flex-col gap-gutter-sm">
        {sortedData.map((row, idx) =>
          mobileRender ? (
            <div key={row[keyField] || idx}>{mobileRender(row)}</div>
          ) : (
            <article
              key={row[keyField] || idx}
              className="bg-surface border border-outline-variant rounded-lg p-gutter-md shadow-sm flex flex-col gap-2 text-body-sm"
            >
              {columns.map((col) => (
                <div key={col.key} className="flex items-start justify-between gap-2">
                  <span className="font-label text-label-sm text-on-surface-variant shrink-0">
                    {col.label}
                  </span>
                  <div className="text-right text-on-surface">
                    {col.render ? col.render(row) : row[col.key]}
                  </div>
                </div>
              ))}
            </article>
          )
        )}
      </div>
    </>
  );
};

export default DataTable;
