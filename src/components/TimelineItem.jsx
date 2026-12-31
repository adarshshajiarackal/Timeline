import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Minus, Plus, Trash2 } from 'lucide-react';
import { memo } from 'react';
import { useEditorStore } from '../store/editorStore.js';
import { MAX_PHOTO_DURATION, MIN_PHOTO_DURATION } from '../utils/timelineUtils.js';

function TimelineItem({ photo, selected, onSelect }) {
  const updatePhoto = useEditorStore((s) => s.updatePhoto);
  const removePhoto = useEditorStore((s) => s.removePhoto);
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: photo.id });
  const edit = (patch) => updatePhoto(photo.id, patch);
  const name = `photo ${photo.order}`;

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`relative flex gap-3 border-b border-line bg-white py-4 pr-1 ${isDragging ? 'z-10 shadow-2xl' : ''}`}
    >
      {selected && <span aria-hidden="true" className="absolute inset-y-4 -left-3 w-[3px] bg-accent" />}
      <button
        ref={setActivatorNodeRef}
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Move ${name}`}
        className="-ml-1 flex w-9 shrink-0 cursor-grab touch-none flex-col items-center justify-center gap-2 text-muted hover:text-ink active:cursor-grabbing"
      >
        <span className="text-sm tabular-nums">{photo.order}</span>
        <GripVertical size={18} strokeWidth={1.5} />
      </button>
      <button type="button" onClick={() => onSelect(photo.id)} aria-label={`Show ${name} in the preview`} aria-pressed={selected} className="h-24 w-20 shrink-0 self-start bg-mist">
        <img src={photo.thumbUrl} alt="" loading="lazy" className="size-full object-cover" />
      </button>
      <div className="min-w-0 flex-1" onFocusCapture={() => selected || onSelect(photo.id)}>
        <input
          className="field py-1.5"
          value={photo.caption}
          maxLength={120}
          placeholder="Add a caption"
          aria-label={`Caption for ${name}`}
          onChange={(e) => edit({ caption: e.target.value })}
        />
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <input
            type="date"
            className="min-h-10 max-w-40 min-w-0 bg-transparent text-muted focus:text-ink"
            value={photo.date}
            aria-label={`Date for ${name}`}
            onChange={(e) => edit({ date: e.target.value })}
          />
          <div className="-mr-1 flex items-center max-sm:-ml-3">
            <button type="button" className="grid size-10 place-items-center disabled:text-[#ccc]" aria-label={`Show ${name} for less time`} disabled={photo.duration <= MIN_PHOTO_DURATION} onClick={() => edit({ duration: photo.duration - 0.5 })}>
              <Minus size={16} />
            </button>
            <span className="w-11 text-center tabular-nums" aria-label={`${photo.duration} seconds`}>
              {photo.duration}s
            </span>
            <button type="button" className="grid size-10 place-items-center disabled:text-[#ccc]" aria-label={`Show ${name} for longer`} disabled={photo.duration >= MAX_PHOTO_DURATION} onClick={() => edit({ duration: photo.duration + 0.5 })}>
              <Plus size={16} />
            </button>
            <button type="button" className="grid size-10 place-items-center text-muted hover:text-accent" aria-label={`Delete ${name}`} onClick={() => removePhoto(photo.id)}>
              <Trash2 size={17} strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}

export default memo(TimelineItem);
