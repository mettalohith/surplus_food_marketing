export const Tabs = ({ tabs = [], activeTab, onChange, ariaLabel = 'Tabs', className = '' }) => (
  <div
    role="tablist"
    aria-label={ariaLabel}
    className={`flex flex-wrap gap-2 border-b border-outline-variant pb-3 ${className}`}
  >
    {tabs.map((tab) => {
      const isActive = activeTab === tab.id;
      return (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={isActive}
          onClick={() => onChange(tab.id)}
          className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-label text-label-md transition-colors ${
            isActive
              ? 'bg-primary-forest text-warm-ivory shadow-sm'
              : 'bg-surface border border-outline-variant text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface'
          }`}
        >
          <span>{tab.label}</span>
          {tab.count !== undefined && (
            <span
              className={`px-1.5 py-0.2 rounded-full text-label-sm tabular-nums ${
                isActive ? 'bg-white/15 text-electric-lime' : 'bg-surface-container text-on-surface-variant'
              }`}
            >
              {tab.count}
            </span>
          )}
        </button>
      );
    })}
  </div>
);

export default Tabs;
