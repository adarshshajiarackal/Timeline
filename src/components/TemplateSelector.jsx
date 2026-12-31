import { useState } from 'react';
import { imageCache } from '../services/imageService.js';
import { player } from '../services/playerService.js';
import { getProject, useEditorStore, useProject } from '../store/editorStore.js';
import { TEMPLATES } from '../templates/index.js';

export default function TemplateSelector() {
  const templateId = useEditorStore((s) => s.templateId);
  const setTemplate = useEditorStore((s) => s.setTemplate);
  const project = useProject();
  const [hovered, setHovered] = useState(null);
  // A moment when a photo (not a title) has settled, so each still represents its style.
  const scenes = project.timeline.scenes.filter((s) => s.type === 'photo');
  const sample = scenes[Math.min(1, scenes.length - 1)];
  const time = sample ? sample.start + sample.duration * 0.7 : 0;

  return (
    <section>
      <h1 className="display text-4xl sm:text-5xl">Template</h1>
      <p className="mt-2 text-sm text-muted">Your photos, four ways. Switch as often as you like.</p>
      <div role="radiogroup" aria-label="Template" className="no-scrollbar -mx-5 mt-7 flex snap-x scroll-px-5 gap-5 overflow-x-auto px-5 pb-3 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-4">
        {TEMPLATES.map((t) => {
          const active = t.id === templateId;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                setTemplate(t.id);
                player.pause();
                if (sample) player.seek(sample.start);
                player.play();
              }}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(t.id)}
              onPointerLeave={() => setHovered(null)}
              className="w-40 shrink-0 snap-start self-start text-left sm:w-auto"
            >
              <span className={`block border p-1.5 transition-colors ${active ? 'border-ink' : 'border-line hover:border-[#999]'}`}>
                <t.Component project={getProject} images={imageCache} playing={hovered === t.id} time={time} resolution={320} key={hovered === t.id ? 'on' : `${templateId}${project.timeline.duration}`} />
              </span>
              <span className="mt-3 flex items-center gap-2">
                {active && <span aria-hidden="true" className="h-3.5 w-[2px] bg-accent" />}
                {t.name}
              </span>
              <span className="mt-1 block text-sm leading-snug text-muted">{t.description}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
