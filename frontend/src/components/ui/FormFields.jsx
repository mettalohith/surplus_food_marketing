import { useState } from 'react';

const BASE_FIELD =
  'w-full rounded border border-outline-variant bg-surface px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-secondary-text focus:border-primary focus:ring-primary transition-colors disabled:bg-surface-container-low disabled:cursor-not-allowed';

export const FieldWrapper = ({ label, hint, error, required, className = '', children }) => (
  <label className={`flex flex-col gap-1.5 ${className}`}>
    {label && (
      <span className="font-label text-label-md text-on-surface">
        {label}
        {required && <span className="text-error ml-0.5">*</span>}
      </span>
    )}
    {children}
    {error ? (
      <span className="text-body-sm text-error">{error}</span>
    ) : hint ? (
      <span className="text-body-sm text-on-surface-variant">{hint}</span>
    ) : null}
  </label>
);

export const Input = ({ label, hint, error, leftIcon, className = '', inputClassName = '', required, ...props }) => (
  <FieldWrapper label={label} hint={hint} error={error} required={required} className={className}>
    <div className="relative flex items-center">
      {leftIcon && (
        <span
          className="material-symbols-outlined absolute left-3 text-on-surface-variant text-title-md pointer-events-none"
          aria-hidden="true"
        >
          {leftIcon}
        </span>
      )}
      <input
        required={required}
        className={`${BASE_FIELD} ${leftIcon ? 'pl-10' : ''} ${error ? 'border-error' : ''} ${inputClassName}`}
        {...props}
      />
    </div>
  </FieldWrapper>
);

export const PasswordInput = ({ label, hint, error, className = '', required, ...props }) => {
  const [visible, setVisible] = useState(false);
  return (
    <FieldWrapper label={label} hint={hint} error={error} required={required} className={className}>
      <div className="relative flex items-center">
        <span
          className="material-symbols-outlined absolute left-3 text-on-surface-variant text-title-md pointer-events-none"
          aria-hidden="true"
        >
          lock
        </span>
        <input
          type={visible ? 'text' : 'password'}
          required={required}
          className={`${BASE_FIELD} pl-10 pr-10 ${error ? 'border-error' : ''}`}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-3 text-on-surface-variant hover:text-on-surface p-1 rounded"
        >
          <span className="material-symbols-outlined text-title-md">
            {visible ? 'visibility_off' : 'visibility'}
          </span>
        </button>
      </div>
    </FieldWrapper>
  );
};

export const SearchInput = ({ className = '', inputClassName = '', ...props }) => (
  <div className={`relative flex items-center ${className}`}>
    <span
      className="material-symbols-outlined absolute left-3 text-on-surface-variant text-title-md pointer-events-none"
      aria-hidden="true"
    >
      search
    </span>
    <input
      type="search"
      className={`${BASE_FIELD} pl-10 ${inputClassName}`}
      {...props}
    />
  </div>
);

export const Textarea = ({ label, hint, error, className = '', rows = 3, required, ...props }) => (
  <FieldWrapper label={label} hint={hint} error={error} required={required} className={className}>
    <textarea
      rows={rows}
      required={required}
      className={`${BASE_FIELD} ${error ? 'border-error' : ''}`}
      {...props}
    />
  </FieldWrapper>
);

export const Select = ({ label, hint, error, className = '', required, children, ...props }) => (
  <FieldWrapper label={label} hint={hint} error={error} required={required} className={className}>
    <select
      required={required}
      className={`${BASE_FIELD} ${error ? 'border-error' : ''}`}
      {...props}
    >
      {children}
    </select>
  </FieldWrapper>
);

export const DateTimePicker = ({ label, hint, error, className = '', required, ...props }) => (
  <FieldWrapper label={label} hint={hint} error={error} required={required} className={className}>
    <input
      type="datetime-local"
      required={required}
      className={`${BASE_FIELD} ${error ? 'border-error' : ''}`}
      {...props}
    />
  </FieldWrapper>
);

export const Checkbox = ({ label, description, className = '', ...props }) => (
  <label className={`inline-flex items-start gap-2.5 cursor-pointer select-none ${className}`}>
    <input
      type="checkbox"
      className="mt-0.5 rounded border-outline text-primary focus:ring-primary"
      {...props}
    />
    <span className="text-body-sm text-on-surface">
      <span className="font-medium block">{label}</span>
      {description && <span className="text-on-surface-variant block">{description}</span>}
    </span>
  </label>
);

export const RadioGroup = ({ label, name, value, onChange, options = [], className = '' }) => (
  <div className={`flex flex-col gap-2 ${className}`} role="radiogroup" aria-label={label}>
    {label && <span className="font-label text-label-md text-on-surface">{label}</span>}
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => {
        const checked = value === opt.value;
        return (
          <label
            key={opt.value}
            className={`cursor-pointer inline-flex items-center gap-2 px-3.5 py-2 rounded border text-body-sm transition-colors ${
              checked
                ? 'border-primary bg-primary-container/60 text-primary-forest font-medium'
                : 'border-outline-variant bg-surface text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={opt.value}
              checked={checked}
              onChange={() => onChange(opt.value)}
              className="text-primary focus:ring-primary"
            />
            <span>{opt.label}</span>
          </label>
        );
      })}
    </div>
  </div>
);

export const Switch = ({ checked, onChange, label, disabled = false }) => (
  <button
    type="button"
    role="switch"
    aria-checked={Boolean(checked)}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className="inline-flex items-center gap-2.5 text-left disabled:opacity-50"
  >
    <span
      className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${
        checked ? 'bg-primary' : 'bg-outline'
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-surface shadow transition-transform mt-0.5 ${
          checked ? 'translate-x-5 ml-0.5' : 'translate-x-0.5'
        }`}
      />
    </span>
    {label && <span className="text-body-sm font-medium text-on-surface">{label}</span>}
  </button>
);
