import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

const looks = {
  solid: 'bg-ink text-white hover:bg-black disabled:bg-[#bbb]',
  outline: 'border border-line bg-white hover:border-ink disabled:text-muted disabled:hover:border-line',
  quiet: 'hover:bg-mist disabled:text-[#bbb]',
  record: 'border border-line bg-white hover:border-accent',
};
export function Button({ look = 'solid', className = '', type = 'button', ...props }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 text-[15px] font-[450] whitespace-nowrap transition-colors ${looks[look]} ${className}`}
      {...props}
    />
  );
}

export function IconButton({ label, className = '', type = 'button', ...props }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-mist disabled:text-[#bbb] ${className}`}
      {...props}
    />
  );
}

export function Toggle({ label, checked, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex min-h-11 w-full items-center justify-between gap-4 text-left text-[15px]">
      {label}
      <span className={`relative h-6 w-10 shrink-0 rounded-full transition-colors ${checked ? 'bg-ink' : 'bg-[#d0d0d0]'}`}>
        <span className={`absolute top-1 left-1 size-4 rounded-full bg-white transition-transform ${checked ? 'translate-x-4' : ''}`} />
      </span>
    </button>
  );
}

export function Slider({ label, value, min, max, step, onChange, format = String }) {
  const id = useId();
  return (
    <div>
      <div className="flex justify-between text-[15px]">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="text-muted tabular-nums">
          {format(value)}
        </output>
      </div>
      <input
        id={id}
        type="range"
        className="range"
        {...{ min, max, step, value }}
        aria-valuetext={format(value)}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

/** A row of mutually exclusive choices. */
export function Choices({ label, value, options, onChange, hideLabel = false }) {
  const name = useId();
  return (
    <fieldset>
      <legend className={hideLabel ? 'sr-only' : 'mb-2 text-[15px]'}>{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={`flex min-h-10 cursor-pointer items-center rounded-full border px-4 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${
              value === o.value ? 'border-ink bg-ink text-white' : 'border-line hover:border-[#999]'
            }`}
            style={o.style}
          >
            <input type="radio" className="sr-only" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function TextField({ label, hint, multiline = false, ...props }) {
  const id = useId();
  const Tag = multiline ? 'textarea' : 'input';
  return (
    <div>
      <label htmlFor={id} className="text-sm text-muted">
        {label}
      </label>
      <Tag id={id} className={`field ${multiline ? 'resize-none' : ''}`} rows={multiline ? 2 : undefined} {...props} />
      {hint && <p className="mt-1.5 text-sm text-muted">{hint}</p>}
    </div>
  );
}

/** Full-screen or centred dialog: traps focus, closes on Escape, returns focus afterwards. */
export function Dialog({ open, onClose, label, children, full = false, dark = false }) {
  const panel = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape') close.current?.();
      if (e.key !== 'Tab') return;
      const items = [...(panel.current?.querySelectorAll('button:not(:disabled),input,a[href],video') ?? [])];
      if (!items.length) return e.preventDefault();
      const edge = e.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge || !panel.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? items.at(-1) : items[0]).focus();
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    const page = document.getElementById('root');
    page.inert = true; // nothing behind the dialog can be focused or clicked
    requestAnimationFrame(() => panel.current?.focus());
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      page.inert = false;
      before?.focus?.();
    };
  }, [open]);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className={`fixed inset-0 z-40 ${full ? (dark ? 'bg-[#0c0c0e] text-white' : 'bg-white') : 'grid place-items-end bg-black/35 sm:place-items-center'}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => !full && e.target === e.currentTarget && onClose?.()}
        >
          <div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            tabIndex={-1}
            className={`outline-none ${full ? 'h-dvh w-full' : 'w-full bg-white p-7 pb-[max(1.75rem,env(safe-area-inset-bottom))] sm:max-w-md sm:rounded-sm'}`}
          >
            {children}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export function Confirm({ open, title, body, action, onConfirm, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} label={title}>
      <h2 className="text-2xl font-light tracking-tight">{title}</h2>
      <p className="mt-3 text-muted">{body}</p>
      <div className="mt-7 flex justify-end gap-2">
        <Button look="quiet" onClick={onClose}>
          Keep it
        </Button>
        <Button
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {action}
        </Button>
      </div>
    </Dialog>
  );
}
