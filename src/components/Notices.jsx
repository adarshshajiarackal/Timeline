import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEditorStore } from '../store/editorStore.js';

export default function Notices() {
  const notices = useEditorStore((s) => s.notices);
  const dismiss = useEditorStore((s) => s.dismiss);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(4.5rem+env(safe-area-inset-top))] z-50 flex flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {notices.map((n) => (
          <motion.div
            key={n.id}
            layout
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="pointer-events-auto flex max-w-lg items-start gap-3 rounded-sm bg-ink py-3 pr-2 pl-4 text-sm text-white shadow-xl"
          >
            {n.tone === 'error' && <span aria-hidden="true" className="mt-0.5 h-4 w-[3px] shrink-0 bg-accent" />}
            <p className="leading-snug">{n.text}</p>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(n.id)} className="-my-1 grid size-7 shrink-0 place-items-center">
              <X size={15} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
