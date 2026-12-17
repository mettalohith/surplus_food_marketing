import { forwardRef } from 'react';

const VARIANT_CLASSES = {
  primary:
    'bg-primary text-on-primary hover:bg-primary-forest shadow-sm border border-transparent',
  forest:
    'bg-primary-forest text-warm-ivory hover:bg-primary shadow-sm border border-transparent',
  lime:
    'bg-electric-lime text-primary-forest hover:brightness-95 shadow-sm border border-transparent font-semibold',
  secondary:
    'bg-surface text-on-surface border border-outline-variant hover:bg-surface-container-low shadow-sm',
  outline:
    'bg-transparent text-primary border border-primary hover:bg-primary-container/50',
  ghost:
    'bg-transparent text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface border border-transparent',
  danger:
    'bg-error text-on-error hover:brightness-95 shadow-sm border border-transparent',
  'danger-outline':
    'bg-transparent text-error border border-error hover:bg-error-container',
};

const SIZE_CLASSES = {
  sm: 'px-3 py-1.5 text-label-sm rounded-sm min-h-[34px]',
  md: 'px-4 py-2.5 text-label-md rounded min-h-[42px]',
  lg: 'px-6 py-3 text-label-lg rounded min-h-[46px]',
  icon: 'w-10 h-10 p-0 rounded-full justify-center',
};

export const Button = forwardRef(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled = false,
      leftIcon,
      rightIcon,
      className = '',
      type = 'button',
      children,
      ...rest
    },
    ref
  ) => {
    const isDisabled = disabled || loading;
    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        className={`inline-flex items-center justify-center gap-2 font-label transition-all duration-150 disabled:opacity-55 disabled:cursor-not-allowed ${
          VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
        } ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
        {...rest}
      >
        {loading ? (
          <span
            className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin shrink-0"
            aria-hidden="true"
          />
        ) : leftIcon ? (
          <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
            {leftIcon}
          </span>
        ) : null}
        {children}
        {!loading && rightIcon && (
          <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
            {rightIcon}
          </span>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
export default Button;
