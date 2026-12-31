export const DEFAULT_PHOTO_DURATION = 3;
export const DEFAULT_TRANSITION = 0.5;
export const MIN_PHOTO_DURATION = 1;
export const MAX_PHOTO_DURATION = 10;
export const TITLE_CARD_DURATION = 2.8;

const EXIF_DATE = /^(\d{4})[:-](\d{2})[:-](\d{2})/;
const NAME_DATE = /(?:^|[^\d])((?:19|20)\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[^\d]|$)/;

/** "2026:04:18 10:00:00" -> "2026-04-18". Kept as text so time zones never shift the day. */
export function isoDateFromExif(value) {
  const match = typeof value === 'string' && value.match(EXIF_DATE);
  if (!match || match[1] === '0000') return '';
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** Phones and WhatsApp put the date in the filename, e.g. IMG_20260418_101112.jpg */
export function isoDateFromFilename(name = '') {
  const match = name.match(NAME_DATE);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : '';
}

export const withOrder = (photos) => photos.map((p, i) => (p.order === i + 1 ? p : { ...p, order: i + 1 }));

/** Sorts by 'upload', 'oldest' or 'newest'. Undated photos go last. 'manual' keeps the order. */
export function sortPhotos(photos, mode) {
  if (mode === 'manual') return withOrder(photos);
  const list = [...photos];
  if (mode === 'upload') {
    list.sort((a, b) => a.uploadIndex - b.uploadIndex);
    return withOrder(list);
  }
  const direction = mode === 'newest' ? -1 : 1;
  // takenAt carries the time of day, but only counts while it agrees with the (editable) date.
  const key = (p) => (p.takenAt?.startsWith(p.date) ? p.takenAt : p.date);
  list.sort((a, b) => {
    if (!a.date || !b.date) return a.date ? -1 : b.date ? 1 : a.uploadIndex - b.uploadIndex;
    return key(a) < key(b) ? -direction : key(a) > key(b) ? direction : a.uploadIndex - b.uploadIndex;
  });
  return withOrder(list);
}

/**
 * Turns photos + settings into a list of timed scenes. Everything that draws or
 * exports the video reads this one structure.
 */
export function buildTimeline(photos, settings) {
  const scenes = [];
  let start = 0;
  const add = (scene) => {
    const transition = scenes.length ? Math.min(settings.transition, scene.duration * 0.6) : 0;
    scenes.push({ ...scene, start, transition, index: scenes.length });
    start += scene.duration;
  };
  if (photos.length && (settings.title.trim() || settings.openingMessage.trim())) {
    add({ type: 'opening', id: 'opening', duration: TITLE_CARD_DURATION });
  }
  photos.forEach((photo, photoIndex) =>
    add({ type: 'photo', id: photo.id, photoIndex, duration: photo.duration })
  );
  if (photos.length && settings.closingMessage.trim()) {
    add({ type: 'closing', id: 'closing', duration: TITLE_CARD_DURATION });
  }
  return { scenes, duration: start, photoCount: photos.length };
}

export function sceneIndexAt(timeline, time) {
  const { scenes } = timeline;
  for (let i = scenes.length - 1; i > 0; i--) if (time >= scenes[i].start - 1e-6) return i;
  return 0;
}

export const frameCount = (timeline, fps) => Math.max(1, Math.round(timeline.duration * fps));
