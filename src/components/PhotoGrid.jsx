import { DndContext, closestCenter } from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { X } from 'lucide-react';
import { memo } from 'react';
import { useTimeline } from '../hooks/useTimeline.js';
import { useEditorStore } from '../store/editorStore.js';
import { formatDate } from '../utils/formatUtils.js';

const Tile = memo(function Tile({ photo }) {
  const removePhoto = useEditorStore((s) => s.removePhoto);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: photo.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`relative ${isDragging ? 'z-10' : ''}`}>
      <div
        {...attributes}
        {...listeners}
        aria-label={`Photo ${photo.order}, ${photo.filename}. Press space to move it.`}
        className={`cursor-grab touch-manipulation border border-line bg-white p-2 pb-0 transition-shadow select-none [-webkit-touch-callout:none] ${isDragging ? 'cursor-grabbing shadow-2xl' : 'shadow-[0_6px_18px_-10px_rgba(0,0,0,.3)]'}`}
      >
        <img src={photo.thumbUrl} alt="" loading="lazy" draggable={false} className="aspect-square w-full bg-mist object-cover" />
        <div className="flex h-10 items-center justify-between gap-2 px-0.5 text-sm">
          <span className="tabular-nums">{photo.order}</span>
          <span className="truncate text-muted">{formatDate(photo.date, 'short') || 'No date'}</span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => removePhoto(photo.id)}
        aria-label={`Remove ${photo.filename}`}
        className="absolute -top-2.5 -right-2.5 grid size-10 place-items-center"
      >
        <span className="grid size-7 place-items-center rounded-full bg-ink text-white">
          <X size={14} />
        </span>
      </button>
    </li>
  );
});

export default function PhotoGrid({ pending }) {
  const { photos, sensors, onDragEnd } = useTimeline();
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={photos} strategy={rectSortingStrategy}>
        <ul className="mt-8 grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {photos.map((photo) => (
            <Tile key={photo.id} photo={photo} />
          ))}
          {Array.from({ length: Math.min(pending, 10) }, (_, i) => (
            <li key={`pending-${i}`} aria-hidden="true" className="border border-line p-2 pb-10">
              <div className="aspect-square animate-pulse bg-mist" />
            </li>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
