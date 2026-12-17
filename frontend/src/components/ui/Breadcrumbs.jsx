import { Link } from 'react-router-dom';

export const Breadcrumbs = ({ items = [], className = '' }) => {
  if (!items.length) return null;
  return (
    <nav aria-label="Breadcrumb" className={`flex flex-wrap items-center gap-1.5 text-body-sm ${className}`}>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={item.label} className="inline-flex items-center gap-1.5">
            {idx > 0 && (
              <span className="material-symbols-outlined text-[15px] text-on-surface-variant" aria-hidden="true">
                chevron_right
              </span>
            )}
            {item.to && !isLast ? (
              <Link to={item.to} className="text-on-surface-variant hover:text-primary font-medium">
                {item.label}
              </Link>
            ) : (
              <span className={isLast ? 'text-on-surface font-semibold' : 'text-on-surface-variant'}>
                {item.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
};

export default Breadcrumbs;
