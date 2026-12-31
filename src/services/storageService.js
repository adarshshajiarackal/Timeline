import { defaultAudio, defaultSettings } from '../store/editorStore.js';
import { withOrder } from '../utils/timelineUtils.js';

const DB = 'timeframe';
const PROJECT = 'project';
const BLOBS = 'blobs';

const promisify = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function open() {
  const request = indexedDB.open(DB, 1);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(PROJECT);
    request.result.createObjectStore(BLOBS);
  };
  return promisify(request);
}

const finished = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error ?? new Error('Storage failed'));
  });

/** Everything except images, audio and temporary URLs. */
function describe(state) {
  const { file: _file, url: _url, ...audio } = state.audio;
  return {
    version: 1,
    templateId: state.templateId,
    sortMode: state.sortMode,
    settings: state.settings,
    audio: { ...audio, stored: Boolean(state.audio.file) },
    photos: state.photos.map(({ file: _f, blob: _b, thumb: _t, imageUrl: _i, thumbUrl: _u, ...rest }) => rest),
  };
}

async function load(db) {
  const tx = db.transaction([PROJECT, BLOBS]);
  const saved = await promisify(tx.objectStore(PROJECT).get('current'));
  if (!saved) return {};
  const blobs = tx.objectStore(BLOBS);
  const keys = await promisify(blobs.getAllKeys());
  const values = await promisify(blobs.getAll());
  const byKey = new Map(keys.map((key, i) => [key, values[i]]));
  const photos = saved.photos
    .filter((p) => byKey.has(`${p.id}:image`) && byKey.has(`${p.id}:thumb`))
    .map((p) => {
      const blob = byKey.get(`${p.id}:image`);
      const thumb = byKey.get(`${p.id}:thumb`);
      return { ...p, blob, thumb, file: blob, imageUrl: URL.createObjectURL(blob), thumbUrl: URL.createObjectURL(thumb) };
    });
  const music = saved.audio?.stored ? byKey.get('music') : null;
  const { stored: _stored, ...audio } = saved.audio ?? {};
  return {
    templateId: saved.templateId,
    sortMode: saved.sortMode,
    settings: { ...defaultSettings, ...saved.settings },
    audio: { ...defaultAudio, ...audio, ...(music ? { file: music, url: URL.createObjectURL(music) } : { name: '', length: 0 }) },
    photos: withOrder(photos),
    selectedId: photos[0]?.id ?? null,
  };
}

/** Restores the last project, then saves changes shortly after they happen. */
export async function startPersistence(store) {
  let db;
  try {
    db = await open();
    store.getState().hydrate(await load(db));
  } catch {
    // Private windows and blocked storage: carry on, just without saving.
    store.getState().hydrate({ storageOk: false });
    return;
  }

  let written = new Map();
  {
    const s = store.getState();
    for (const p of s.photos) written.set(`${p.id}:image`, p.blob).set(`${p.id}:thumb`, p.thumb);
    if (s.audio.file) written.set('music', s.audio.file);
  }

  async function save() {
    const state = store.getState();
    const wanted = new Map();
    for (const p of state.photos) wanted.set(`${p.id}:image`, p.blob).set(`${p.id}:thumb`, p.thumb);
    if (state.audio.file) wanted.set('music', state.audio.file);
    const tx = db.transaction([PROJECT, BLOBS], 'readwrite');
    const blobs = tx.objectStore(BLOBS);
    // Only touch blobs that changed; photos can be large.
    for (const key of written.keys()) if (!wanted.has(key)) blobs.delete(key);
    for (const [key, blob] of wanted) if (written.get(key) !== blob) blobs.put(blob, key);
    tx.objectStore(PROJECT).put(describe(state), 'current');
    await finished(tx);
    written = wanted;
  }

  let timer;
  let running = Promise.resolve();
  const flush = () => {
    clearTimeout(timer);
    timer = null;
    running = running.then(save).then(
      () => store.getState().storageOk || store.setState({ storageOk: true }),
      () => {
        if (!store.getState().storageOk) return;
        store.setState({ storageOk: false });
        store.getState().notify('This browser is out of storage, so changes won’t be saved. You can keep working and export as normal.', 'error');
      }
    );
  };
  let last = store.getState();
  store.subscribe((s) => {
    const changed = ['photos', 'settings', 'audio', 'templateId', 'sortMode'].some((k) => s[k] !== last[k]);
    last = s;
    if (!changed) return;
    clearTimeout(timer);
    timer = setTimeout(flush, 400);
  });
  document.addEventListener('visibilitychange', () => document.hidden && timer && flush());
}
