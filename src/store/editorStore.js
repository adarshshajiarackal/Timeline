import { create } from 'zustand';
import { DEFAULT_PHOTO_DURATION, DEFAULT_TRANSITION, MAX_PHOTO_DURATION, MIN_PHOTO_DURATION, buildTimeline, sortPhotos, withOrder } from '../utils/timelineUtils.js';
import { getTemplate } from '../templates/index.js';

export const defaultSettings = {
  title: '',
  openingMessage: '',
  closingMessage: '',
  backgroundColor: null, // null = the template's own colour
  fontStyle: 'auto',
  fontSize: 1,
  textPosition: 'auto',
  photoFit: 'fill',
  showDates: true,
  showCaptions: true,
  transition: DEFAULT_TRANSITION,
};
export const defaultAudio = {
  file: null,
  url: '',
  name: '',
  length: 0,
  volume: 0.8,
  muted: false,
  fadeIn: 1,
  fadeOut: 2,
};
const idleRecording = { status: 'idle', countdown: 0, elapsed: 0, progress: 0, error: '' };
const idleExport = { status: 'idle', stage: '', progress: 0, eta: null, error: '' };

const release = (...urls) => urls.forEach((url) => url && URL.revokeObjectURL(url));
const clampDuration = (v) => Math.min(MAX_PHOTO_DURATION, Math.max(MIN_PHOTO_DURATION, Math.round(v * 10) / 10 || DEFAULT_PHOTO_DURATION));

const photosSlice = (set, get) => ({
  photos: [],
  sortMode: 'upload',
  selectedId: null,
  addPhotos: (incoming) =>
    set((s) => {
      let next = s.photos.reduce((m, p) => Math.max(m, p.uploadIndex), 0);
      const added = incoming.map((p) => ({ caption: '', duration: DEFAULT_PHOTO_DURATION, ...p, uploadIndex: ++next }));
      const photos = sortPhotos([...s.photos, ...added], s.sortMode);
      return { photos, selectedId: s.selectedId ?? photos[0]?.id ?? null };
    }),
  updatePhoto: (id, patch) =>
    set((s) => {
      const clean = 'duration' in patch ? { ...patch, duration: clampDuration(patch.duration) } : patch;
      return { photos: s.photos.map((p) => (p.id === id ? { ...p, ...clean } : p)) };
    }),
  setAllDurations: (duration) => set((s) => ({ photos: s.photos.map((p) => ({ ...p, duration: clampDuration(duration) })) })),
  removePhoto: (id) => {
    const index = get().photos.findIndex((p) => p.id === id);
    if (index < 0) return;
    const gone = get().photos[index];
    set((s) => {
      const photos = withOrder(s.photos.filter((p) => p.id !== id));
      const neighbour = photos[Math.min(index, photos.length - 1)]?.id ?? null;
      return { photos, selectedId: s.selectedId === id ? neighbour : s.selectedId };
    });
    release(gone.imageUrl, gone.thumbUrl);
  },
  clearPhotos: () => {
    const { photos } = get();
    set({ photos: [], selectedId: null, sortMode: 'upload' });
    photos.forEach((p) => release(p.imageUrl, p.thumbUrl));
  },
  setSortMode: (sortMode) => set((s) => ({ sortMode, photos: sortPhotos(s.photos, sortMode) })),
  movePhoto: (fromId, toId) =>
    set((s) => {
      const from = s.photos.findIndex((p) => p.id === fromId);
      const to = s.photos.findIndex((p) => p.id === toId);
      if (from < 0 || to < 0 || from === to) return s;
      const photos = [...s.photos];
      photos.splice(to, 0, ...photos.splice(from, 1));
      return { photos: withOrder(photos), sortMode: 'manual' };
    }),
  selectPhoto: (selectedId) => set({ selectedId }),
});

const settingsSlice = (set) => ({
  templateId: 'polaroid',
  settings: defaultSettings,
  setTemplate: (templateId) => set({ templateId }),
  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
});

const audioSlice = (set, get) => ({
  audio: defaultAudio,
  setAudioFile: ({ file, name, length }) => {
    release(get().audio.url);
    set((s) => ({ audio: { ...s.audio, file, name, length, url: URL.createObjectURL(file) } }));
  },
  updateAudio: (patch) => set((s) => ({ audio: { ...s.audio, ...patch } })),
  removeAudio: () => {
    release(get().audio.url);
    set((s) => ({ audio: { ...s.audio, file: null, url: '', name: '', length: 0 } }));
  },
});

/** Only coarse playback facts live here. The per-frame clock stays in the player, outside React. */
const playbackSlice = (set) => ({
  playback: { playing: false, sceneIndex: 0, monitorMuted: false },
  setPlayback: (patch) => set((s) => ({ playback: { ...s.playback, ...patch } })),
});

const outputSlice = (set, get) => ({
  recording: idleRecording,
  exporting: idleExport,
  result: null, // { blob, url, duration, width, height, size, format, name }
  setRecording: (patch) => set((s) => ({ recording: { ...s.recording, ...patch } })),
  resetRecording: () => set({ recording: idleRecording }),
  setExporting: (patch) => set((s) => ({ exporting: { ...s.exporting, ...patch } })),
  resetExporting: () => set({ exporting: idleExport }),
  setResult: (result) => {
    release(get().result?.url);
    set({ result: result ? { ...result, url: URL.createObjectURL(result.blob) } : null });
  },
});

let noticeId = 0;
const appSlice = (set, get) => ({
  hydrated: false,
  storageOk: true,
  notices: [],
  notify: (text, tone = 'info') => {
    const id = ++noticeId;
    set((s) => ({ notices: [...s.notices.filter((n) => n.text !== text).slice(-2), { id, text, tone }] }));
    setTimeout(() => get().dismiss(id), tone === 'error' ? 9000 : 5000);
  },
  dismiss: (id) => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),
  hydrate: (saved) => set({ ...saved, hydrated: true }),
  clearProject: () => {
    get().clearPhotos();
    get().removeAudio();
    get().setResult(null);
    set({ templateId: 'polaroid', settings: defaultSettings, audio: defaultAudio, recording: idleRecording, exporting: idleExport });
  },
});

export const useEditorStore = create((set, get) => ({
  ...photosSlice(set, get),
  ...settingsSlice(set, get),
  ...audioSlice(set, get),
  ...playbackSlice(set, get),
  ...outputSlice(set, get),
  ...appSlice(set, get),
}));

let memo = {};
/** The one description of the video that preview, recorder and exporter all draw from. */
export function getProject(state = useEditorStore.getState()) {
  const { photos, settings, templateId } = state;
  if (memo.photos !== photos || memo.settings !== settings || memo.templateId !== templateId) {
    memo = { photos, settings, templateId, project: { photos, settings, template: getTemplate(templateId), timeline: buildTimeline(photos, settings) } };
  }
  return memo.project;
}
export const useProject = () => useEditorStore(getProject);
