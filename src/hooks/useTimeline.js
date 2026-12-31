import { KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useCallback } from 'react';
import { player } from '../services/playerService.js';
import { useEditorStore } from '../store/editorStore.js';

/** Shared reordering and selection behaviour for the photo grid and the timeline. */
export function useTimeline() {
  const photos = useEditorStore((s) => s.photos);
  const selectedId = useEditorStore((s) => s.selectedId);
  const movePhoto = useEditorStore((s) => s.movePhoto);
  const selectPhoto = useEditorStore((s) => s.selectPhoto);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // A short hold separates dragging from scrolling on touch screens.
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );
  const onDragEnd = useCallback(({ active, over }) => over && movePhoto(active.id, over.id), [movePhoto]);
  const select = useCallback(
    (id) => {
      selectPhoto(id);
      player.pause();
      player.seekPhoto(id);
    },
    [selectPhoto]
  );
  return { photos, selectedId, sensors, onDragEnd, select };
}
