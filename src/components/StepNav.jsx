import { Images, LayoutTemplate, ListOrdered, Play, SlidersHorizontal } from 'lucide-react';
import { STEPS, navigate } from '../hooks/useRoute.js';

const icons = { photos: Images, timeline: ListOrdered, template: LayoutTemplate, customize: SlidersHorizontal, export: Play };

/** Bottom editing navigation. */
export default function StepNav({ step, locked }) {
  return (
    <nav aria-label="Editor" className="shrink-0 border-t border-line bg-white pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-xl">
        {STEPS.map(({ id, label }) => {
          const Icon = icons[id];
          const active = id === step;
          return (
            <li key={id} className="flex-1">
              <button
                type="button"
                disabled={locked && id !== 'photos'}
                aria-current={active ? 'step' : undefined}
                onClick={() => navigate(`create/${id}`)}
                className={`relative flex h-16 w-full flex-col items-center justify-center gap-1.5 text-xs transition-colors disabled:text-[#c4c4c4] ${active ? 'text-ink' : 'text-muted hover:text-ink'}`}
              >
                {active && <span className="absolute top-0 h-2.5 w-[2px] bg-accent" />}
                <Icon size={20} strokeWidth={1.5} />
                {label}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
