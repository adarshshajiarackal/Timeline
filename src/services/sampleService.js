import { defaultSettings } from '../store/editorStore.js';
import { buildTimeline } from '../utils/timelineUtils.js';
import { ImageCache } from './imageService.js';

const SAMPLES = [
  ['ridge-at-dawn', '2026-01-17', 'First light on the ridge'],
  ['morning-tide', '2026-03-08', 'Low tide, no plans'],
  ['forest-fog', '2026-04-18', 'Fog in the pines'],
  ['poppy-field', '2026-05-30', 'The long way home'],
  ['dune-walk', '2026-08-02', 'Barefoot all day'],
  ['camp-under-stars', '2026-10-11', 'Too many stars to count'],
];
const url = (name) => `${import.meta.env.BASE_URL}samples/${name}.jpg`;

export const sampleImages = new ImageCache(0);
export const samplePhotos = [];
let ready;
/** Landing-page demo photos. Kept apart from the visitor's own project. */
export function loadSamples() {
  ready ??= Promise.all(
    SAMPLES.map(async ([name, date, caption]) => {
      const blob = await (await fetch(url(name))).blob();
      const size = await createImageBitmap(blob);
      const { width, height } = size;
      size.close?.();
      return { id: name, blob, thumb: blob, width, height, date, caption, duration: 2.4 };
    })
  ).then((list) => {
    samplePhotos.push(...list);
    sampleImages.sync(samplePhotos);
  });
  return ready;
}

const demoSettings = { ...defaultSettings, transition: 0.8 };
export function sampleProject(template, settings) {
  const merged = { ...demoSettings, ...settings };
  return { template, photos: samplePhotos, settings: merged, timeline: buildTimeline(samplePhotos, merged) };
}

/** The same photos as real files, for trying the editor without your own pictures. */
export async function sampleFiles() {
  return Promise.all(
    SAMPLES.map(async ([name, date, caption]) => {
      const blob = await (await fetch(url(name))).blob();
      return { file: new File([blob], `${name}.jpg`, { type: 'image/jpeg' }), extra: { date, caption, dateSource: 'filename' } };
    })
  );
}
