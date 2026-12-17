import { useEffect, useRef, useState } from 'react';

export const Tooltip = ({ text, children, position = 'top' }) => {
  const [open, setOpen] = useState(false);
  const posCls =
    position === 'bottom'
      ? 'top-full mt-1.5 left-1/2 -translate-x-1/2'
      : 'bottom-full mb-1.5 left-1/2 -translate-x-1/2';

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && text && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute z-40 whitespace-nowrap rounded bg-charcoal text-warm-ivory px-2.5 py-1 text-label-sm shadow-md ${posCls}`}
        >
          {text}
        </span>
      )}
    </span>
  );
};

export const Popover = ({ trigger, children, align = 'right', className = '' }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  return (
    <div ref={ref} className="relative inline-block">
      <div onClick={() => setOpen((o) => !o)}>{trigger}</div>
      {open && (
        <div
          className={`absolute z-40 mt-2 w-72 rounded-lg bg-surface border border-outline-variant shadow-md p-gutter-md ${
            align === 'left' ? 'left-0' : 'right-0'
          } ${className}`}
        >
          {children}
        </div>
      )}
    </div>
  );
};
