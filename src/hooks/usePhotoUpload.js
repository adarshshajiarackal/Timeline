import { useCallback, useState } from 'react';
import { LIMITS, processPhoto } from '../services/imageService.js';
import { sampleFiles } from '../services/sampleService.js';
import { useEditorStore } from '../store/editorStore.js';
import { formatBytes, plural } from '../utils/formatUtils.js';

export function usePhotoUpload() {
  // How many files are still being read, for placeholders and the status line.
  const [busy, setBusy] = useState({ done: 0, total: 0 });

  const add = useCallback(async (entries) => {
    const { addPhotos, notify } = useEditorStore.getState();
    const room = LIMITS.photos - useEditorStore.getState().photos.length;
    if (room <= 0) return notify(`You’ve reached the limit of ${LIMITS.photos} photos. Remove some to add others.`, 'error');
    const batch = entries.slice(0, room);
    const errors = [];
    if (entries.length > room) errors.push(`Only ${plural(room, 'more photo')} fit. The limit is ${LIMITS.photos}.`);
    setBusy((b) => ({ done: b.done, total: b.total + batch.length }));

    // Two at a time: quick, without decoding dozens of large photos at once.
    const results = new Array(batch.length);
    let next = 0;
    let flushed = 0;
    const work = async () => {
      while (next < batch.length) {
        const i = next++;
        const { file, extra } = batch[i];
        try {
          results[i] = { ...(await processPhoto(file)), ...extra };
        } catch (error) {
          results[i] = null;
          errors.push(error.message);
        }
        setBusy((b) => ({ ...b, done: b.done + 1 }));
        // Publish in the order chosen, as soon as each run of photos is ready.
        const ready = [];
        while (flushed < batch.length && results[flushed] !== undefined) ready.push(results[flushed++]);
        const good = ready.filter(Boolean);
        if (good.length) addPhotos(good);
      }
    };
    await Promise.all([work(), work()]);
    setBusy((b) => (b.done >= b.total ? { done: 0, total: 0 } : b));

    if (errors.length) notify(errors.length > 2 ? `${errors[0]} ${plural(errors.length - 1, 'other file')} couldn’t be added either.` : errors.join(' '), 'error');
    const size = useEditorStore.getState().photos.reduce((n, p) => n + p.size, 0);
    if (size > LIMITS.totalSize) notify(`Your photos add up to ${formatBytes(size)}. Projects over ${formatBytes(LIMITS.totalSize)} need more memory and take longer to export.`);
  }, []);

  const addFiles = useCallback((files) => files.length && add([...files].map((file) => ({ file }))), [add]);
  const addSamples = useCallback(async () => {
    try {
      await add(await sampleFiles());
    } catch {
      useEditorStore.getState().notify('The sample photos couldn’t be loaded. Check your connection.', 'error');
    }
  }, [add]);

  return { addFiles, addSamples, pending: busy.total - busy.done, busy: busy.total > 0 };
}
