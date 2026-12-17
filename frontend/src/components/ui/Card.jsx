import CountUp from '../reactbits/CountUp';

export const Card = ({ children, className = '', padding = 'p-gutter-lg', elevated = false }) => (
  <div
    className={`bg-surface border border-outline-variant rounded-lg ${padding} ${
      elevated ? 'shadow-md' : 'shadow-sm'
    } ${className}`}
  >
    {children}
  </div>
);

export const StatCard = ({
  label,
  value = 0,
  prefix = '',
  suffix = '',
  decimals = 0,
  hint,
  icon,
  variant = 'default',
  className = '',
}) => {
  const isForest = variant === 'forest';
  const isSage = variant === 'sage';
  const isAmber = variant === 'amber';

  const containerCls = isForest
    ? 'bg-primary-forest text-warm-ivory border-primary-forest'
    : isSage
    ? 'bg-muted-sage text-primary-forest border-primary/25'
    : isAmber
    ? 'bg-discount-highlight text-on-discount-highlight border-accent/40'
    : 'bg-surface text-on-surface border-outline-variant';

  const labelCls = isForest
    ? 'text-warm-ivory/80'
    : isSage
    ? 'text-primary-forest/80'
    : isAmber
    ? 'text-on-discount-highlight/80'
    : 'text-on-surface-variant';

  const numericValue = Number(value);
  const isNumber = Number.isFinite(numericValue);

  return (
    <article
      className={`border rounded-lg p-gutter-md shadow-sm flex flex-col justify-between gap-2 ${containerCls} ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className={`text-body-sm font-medium ${labelCls}`}>{label}</span>
        {icon && (
          <span
            className={`w-8 h-8 rounded-md flex items-center justify-center shrink-0 ${
              isForest ? 'bg-white/10 text-electric-lime' : 'bg-primary-container/70 text-primary-forest'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {icon}
            </span>
          </span>
        )}
      </div>
      <p className="font-headline text-headline-md tabular-nums">
        {isNumber ? (
          <CountUp
            to={numericValue}
            duration={1.1}
            separator=","
            decimals={decimals}
            prefix={prefix}
            suffix={suffix}
          />
        ) : (
          `${prefix}${value}${suffix}`
        )}
      </p>
      {hint && <span className={`text-label-sm font-label ${labelCls}`}>{hint}</span>}
    </article>
  );
};

export default Card;
