import { isoDateFromExif, isoDateFromFilename } from '../utils/timelineUtils.js';
import { formatBytes } from '../utils/formatUtils.js';

export const LIMITS = {
  photos: 50,
  fileSize: 15 * 1024 * 1024,
  totalSize: 100 * 1024 * 1024,
  minEdge: 100,
  maxPixels: 120_000_000,
  workingEdge: 2160,
  thumbEdge: 560,
};
export const ACCEPT = '.jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif';

const EXTENSIONS = /\.(jpe?g|png|webp|heic|heif)$/i;
const MIME = /^image\/(jpeg|jpg|png|webp|heic|heif)$/i;
const isHeic = (file) => /\.(heic|heif)$/i.test(file.name) || /hei[cf]/i.test(file.type);

/** Returns a message explaining why a file can't be used, or '' if it can. */
export function validateFile(file) {
  if (!EXTENSIONS.test(file.name) && !MIME.test(file.type)) return `${file.name} isn’t a JPG, PNG, WebP or HEIC photo.`;
  if (!file.size) return `${file.name} is empty.`;
  if (file.size > LIMITS.fileSize) return `${file.name} is ${formatBytes(file.size)}. The limit is ${formatBytes(LIMITS.fileSize)} per photo.`;
  return '';
}

async function decode(file) {
  try {
    return { bitmap: await createImageBitmap(file), source: file };
  } catch (error) {
    if (!isHeic(file)) throw error;
    // Most browsers can't read HEIC, so load a decoder the first time one appears.
    const { heicTo } = await import('heic-to');
    const jpeg = await heicTo({ blob: file, type: 'image/jpeg', quality: 0.92 });
    return { bitmap: await createImageBitmap(jpeg), source: jpeg, converted: true };
  }
}

function scaledBlob(bitmap, edge, quality) {
  const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFFFFF'; // transparent PNGs become white, like a print
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => {
        const { width, height } = canvas;
        canvas.width = canvas.height = 0; // frees memory straight away on iOS
        blob ? resolve({ blob, width, height }) : reject(new Error('Not enough memory'));
      },
      'image/jpeg',
      quality
    )
  );
}

async function readDate(file) {
  try {
    const { default: exifr } = await import('exifr');
    const tags = await exifr.parse(file, { pick: ['DateTimeOriginal', 'CreateDate'], reviveValues: false });
    const taken = tags?.DateTimeOriginal ?? tags?.CreateDate;
    const date = isoDateFromExif(taken);
    if (date) return { date, takenAt: `${date}T${String(taken).slice(11, 19)}`, dateSource: 'camera' };
  } catch {
    // No readable metadata; try the filename instead.
  }
  const date = isoDateFromFilename(file.name);
  return { date, takenAt: '', dateSource: date ? 'filename' : '' };
}

/** Validates, decodes, converts and shrinks one photo. Nothing leaves the browser. */
export async function processPhoto(file) {
  const problem = validateFile(file);
  if (problem) throw new Error(problem);
  let decoded;
  try {
    decoded = await decode(file);
  } catch {
    throw new Error(`${file.name} couldn’t be opened. It may be damaged or in an unusual format.`);
  }
  const { bitmap, source, converted } = decoded;
  try {
    if (Math.min(bitmap.width, bitmap.height) < LIMITS.minEdge) throw new Error(`${file.name} is too small to use (${bitmap.width} × ${bitmap.height}).`);
    if (bitmap.width * bitmap.height > LIMITS.maxPixels) throw new Error(`${file.name} is too large to open here (${bitmap.width} × ${bitmap.height}).`);
    const fits = Math.max(bitmap.width, bitmap.height) <= LIMITS.workingEdge && /jpe?g/.test(source.type) && source.size < 4e6;
    const working = fits
      ? { blob: converted ? source : file, width: bitmap.width, height: bitmap.height }
      : await scaledBlob(bitmap, LIMITS.workingEdge, 0.9);
    const thumb = await scaledBlob(bitmap, LIMITS.thumbEdge, 0.8);
    return {
      id: globalThis.crypto?.randomUUID?.() ?? `p${Date.now()}${Math.random().toString(36).slice(2)}`,
      filename: file.name,
      size: file.size,
      file,
      ...working,
      thumb: thumb.blob,
      ...(await readDate(file)),
      imageUrl: URL.createObjectURL(working.blob),
      thumbUrl: URL.createObjectURL(thumb.blob),
    };
  } finally {
    bitmap.close?.();
  }
}

/**
 * Decoded images are huge (a 50-photo project would need ~700 MB), so only the ones
 * around the playhead are kept. Thumbnails stand in until a full image is ready.
 */
export class ImageCache {
  constructor(capacity = 12) {
    this.capacity = capacity;
    this.photos = new Map();
    this.thumbs = new Map();
    this.full = new Map();
    this.pending = new Map();
    this.listeners = new Set();
    this.get = (id) => this.full.get(id) ?? this.thumbs.get(id) ?? null;
    this.getThumb = (id) => this.thumbs.get(id) ?? null;
  }

  onLoad(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  sync(photos) {
    const next = new Map(photos.map((p) => [p.id, p]));
    for (const id of this.photos.keys()) {
      if (next.has(id)) continue;
      this.full.get(id)?.close?.();
      this.thumbs.get(id)?.close?.();
      this.full.delete(id);
      this.thumbs.delete(id);
    }
    this.photos = next;
    for (const { id, thumb } of photos) if (!this.thumbs.has(id)) this.load(this.thumbs, id, thumb).catch(() => {});
  }

  load(target, id, blob) {
    const key = `${target === this.full ? 'full' : 'thumb'}:${id}`;
    if (!this.pending.has(key)) {
      const job = createImageBitmap(blob)
        .then((bitmap) => {
          if (!this.photos.has(id)) return bitmap.close?.();
          target.set(id, bitmap);
          this.listeners.forEach((fn) => fn());
        })
        .finally(() => this.pending.delete(key));
      this.pending.set(key, job);
    }
    return this.pending.get(key);
  }

  /** Decodes the given photos at full size, evicting the least recently used. Rejects if one can't be read. */
  async ensure(ids) {
    const jobs = [];
    for (const id of ids) {
      const ready = this.full.get(id);
      if (ready) {
        this.full.delete(id);
        this.full.set(id, ready);
      } else if (this.photos.has(id)) jobs.push(this.load(this.full, id, this.photos.get(id).blob));
    }
    if (jobs.length) await Promise.all(jobs);
    for (const id of this.full.keys()) {
      if (this.full.size <= this.capacity) break;
      if (ids.includes(id)) continue;
      this.full.get(id).close?.();
      this.full.delete(id);
    }
  }
}

export const imageCache = new ImageCache();
