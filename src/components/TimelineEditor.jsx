import { DndContext, closestCenter } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useEffect, useRef } from 'react';
import { usePhotoUpload } from '../hooks/usePhotoUpload.js';
import { useTimeline } from '../hooks/useTimeline.js';
import { useEditorStore, useProject } from '../store/editorStore.js';
import { formatTime, plural } from '../utils/formatUtils.js';
import { AddPhotosButton } from './PhotoUploader.jsx';
import TimelineItem from './TimelineItem.jsx';
import { TextField, Toggle } from './ui.jsx';

/** Swipeable strip of every photo for jumping around quickly. */
function Filmstrip({ photos, selectedId, select }) {
  const current = useRef(null);
  useEffect(() => {
    const node = current.current;
    const box = node?.parentElement;
    box?.scrollTo({ left: node.offsetLeft - box.clientWidth / 2 + node.clientWidth / 2, behavior: 'smooth' });
  }, [selectedId]);
  return (
    <div className="no-scrollbar relative -mx-5 flex gap-1.5 overflow-x-auto px-5 pt-1 sm:-mx-8 sm:px-8" role="group" aria-label="Jump to a photo">
      {photos.map((p) => (
        <button key={p.id} ref={p.id === selectedId ? current : null} type="button" onClick={() => select(p.id)} aria-label={`Go to photo ${p.order}`} aria-pressed={p.id === selectedId} className="group shrink-0">
          <img src={p.thumbUrl} alt="" loading="lazy" className={`h-16 w-12 object-cover transition-opacity ${p.id === selectedId ? '' : 'opacity-55 group-hover:opacity-100'}`} />
          <span className="flex h-6 items-end justify-center">
            <span className={`w-[2px] ${p.id === selectedId ? 'h-4 bg-accent' : 'h-2 bg-[#bbb]'}`} />
          </span>
        </button>
      ))}
    </div>
  );
}

/** Titles sit in the timeline as its first and last items. */
export function TitleFields() {
  const settings = useEditorStore((s) => s.settings);
  const update = useEditorStore((s) => s.updateSettings);
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <TextField label="Video title" value={settings.title} maxLength={80} placeholder="Our year, 2026" onChange={(e) => update({ title: e.target.value })} />
      <TextField label="Opening message" value={settings.openingMessage} maxLength={140} placeholder="A few days worth keeping" onChange={(e) => update({ openingMessage: e.target.value })} />
    </div>
  );
}
export function ClosingField() {
  const value = useEditorStore((s) => s.settings.closingMessage);
  const update = useEditorStore((s) => s.updateSettings);
  return <TextField label="Closing message" value={value} maxLength={140} placeholder="Until next time" onChange={(e) => update({ closingMessage: e.target.value })} />;
}

export default function TimelineEditor() {
  const { photos, selectedId, sensors, onDragEnd, select } = useTimeline();
  const { timeline } = useProject();
  const { addFiles, busy } = usePhotoUpload();
  const showDates = useEditorStore((s) => s.settings.showDates);
  const showCaptions = useEditorStore((s) => s.settings.showCaptions);
  const update = useEditorStore((s) => s.updateSettings);

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-4xl sm:text-5xl">Timeline</h1>
          <p className="mt-2 text-sm text-muted">
            {plural(photos.length, 'photo')}, {formatTime(timeline.duration)} long
          </p>
        </div>
        <AddPhotosButton look="outline" onFiles={addFiles} disabled={busy}>
          {busy ? 'Adding…' : 'Add photos'}
        </AddPhotosButton>
      </div>
      <div className="mt-6">
        <Filmstrip {...{ photos, selectedId, select }} />
      </div>
      <div className="mt-6">
        <TitleFields />
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={photos} strategy={verticalListSortingStrategy}>
          <ol className="mt-4">
            {photos.map((photo) => (
              <TimelineItem key={photo.id} photo={photo} selected={photo.id === selectedId} onSelect={select} />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="mt-6">
        <ClosingField />
      </div>
      <div className="mt-6 grid gap-x-10 sm:grid-cols-2">
        <Toggle label="Show captions in the video" checked={showCaptions} onChange={(v) => update({ showCaptions: v })} />
        <Toggle label="Show dates in the video" checked={showDates} onChange={(v) => update({ showDates: v })} />
      </div>
    </section>
  );
}
