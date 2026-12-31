import { STEPS } from '../hooks/useRoute.js';

/** The workflow drawn as timeline ticks; the current step is the raised one. */
export default function ProgressIndicator({ step }) {
  const at = STEPS.findIndex((s) => s.id === step);
  return (
    <div
      role="progressbar"
      aria-label="Progress"
      aria-valuemin={1}
      aria-valuemax={STEPS.length}
      aria-valuenow={at + 1}
      aria-valuetext={`Step ${at + 1} of ${STEPS.length}, ${STEPS[at]?.label}`}
      className="flex h-6 items-end gap-2"
    >
      {STEPS.map((s, i) => (
        <span key={s.id} className={`w-[2px] transition-all duration-300 ${i === at ? 'h-6 bg-accent' : i < at ? 'h-3 bg-ink' : 'h-3 bg-[#cfcfcf]'}`} />
      ))}
      <span className="ml-2 text-sm leading-none text-muted tabular-nums">
        {at + 1} of {STEPS.length}
      </span>
    </div>
  );
}
