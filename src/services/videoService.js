import { FPS, HEIGHT, WIDTH, photoIdsNear, renderFrame } from '../utils/animationEngine.js';
import { frameCount } from '../utils/timelineUtils.js';
import { loadFonts } from '../utils/drawing.js';
import { renderSoundtrack } from './audioService.js';
import { imageCache } from './imageService.js';

const CORE_BASE = import.meta.env.VITE_FFMPEG_BASE_URL || `${import.meta.env.BASE_URL}ffmpeg/`;
const BATCH = 45;

export class CancelledError extends Error {
  name = 'CancelledError';
}
const check = (signal) => {
  if (signal?.aborted) throw new CancelledError('Cancelled');
};

/* ---------- FFmpeg engine ---------- */
let corePromise = null;

async function download(url, onProgress) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const total = Number(response.headers.get('content-length')) || 12_300_000;
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(Math.min(1, received / total));
  }
  let blob = new Blob(chunks);
  // The core is shipped gzipped; unpack unless the server already did.
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') throw new Error('This browser is too old to unpack the video engine');
    blob = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
  }
  return blob;
}

/** Fetched once, on first use, from this site. Later runs reuse the same files. */
function loadCore(onProgress) {
  corePromise ??= (async () => {
    const [js, wasm] = await Promise.all([
      download(`${CORE_BASE}ffmpeg-core.js`, () => {}),
      download(`${CORE_BASE}ffmpeg-core.wasm.bin`, onProgress),
    ]);
    return {
      coreURL: URL.createObjectURL(new Blob([js], { type: 'text/javascript' })),
      wasmURL: URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })),
    };
  })().catch((cause) => {
    corePromise = null;
    throw new Error('The video engine couldn’t be loaded. Check your connection and try again.', { cause });
  });
  return corePromise;
}

/** Starts FFmpeg in its own Web Worker, runs the job, and always shuts it down to free memory. */
async function withFFmpeg({ signal, onLoad = () => {} }, job) {
  if (typeof WebAssembly === 'undefined' || typeof Worker === 'undefined') throw new Error('This browser can’t run the video engine.');
  const [{ FFmpeg }, urls] = await Promise.all([import('@ffmpeg/ffmpeg'), loadCore(onLoad)]);
  check(signal);
  const ffmpeg = new FFmpeg();
  const log = [];
  ffmpeg.on('log', ({ message }) => {
    log.push(message);
    if (log.length > 300) log.shift();
  });
  const stop = () => ffmpeg.terminate();
  signal?.addEventListener('abort', stop, { once: true });
  const run = async (args) => {
    const code = await ffmpeg.exec(['-hide_banner', '-y', ...args]);
    check(signal);
    if (code !== 0) throw new Error(`FFmpeg stopped: ${log.slice(-4).join(' / ')}`);
  };
  try {
    await ffmpeg.load(urls);
    check(signal);
    return await job(ffmpeg, run, log);
  } catch (error) {
    if (signal?.aborted) throw new CancelledError('Cancelled');
    throw error;
  } finally {
    signal?.removeEventListener('abort', stop);
    ffmpeg.terminate(); // drops its whole in-memory file system
  }
}

/* ---------- frames -> H.264 ---------- */
const COLOR = ['-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];

/** Yields without setTimeout's one-second throttle, so exports continue in a background tab. */
const breathe = () =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(0);
  });

function makeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  return { canvas, ctx: canvas.getContext('2d', { alpha: false }) };
}

/** Draws frame n. Time comes from the frame number, never from a clock. */
async function drawFrame(ctx, project, n) {
  const time = n / FPS;
  await imageCache.ensure(photoIdsNear(project, time));
  renderFrame(ctx, project, imageCache.get, time);
}

async function deviceEncoderConfig() {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
    const config = { codec, width: WIDTH, height: HEIGHT, framerate: FPS, bitrate: 9_000_000, avc: { format: 'annexb' } };
    try {
      if ((await VideoEncoder.isConfigSupported(config)).supported) return config;
    } catch {
      // try the next profile
    }
  }
  return null;
}

/** Fast path: the device's own H.264 encoder. FFmpeg still assembles the MP4. */
async function encodeOnDevice(project, config, { total, onFrame, signal }) {
  const { canvas, ctx } = makeCanvas();
  const chunks = [];
  let failure = null;
  let lastTimestamp = -1;
  const encoder = new VideoEncoder({
    output: (chunk) => {
      if (chunk.timestamp <= lastTimestamp) failure = new Error('Encoder reordered frames');
      lastTimestamp = chunk.timestamp;
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      chunks.push(bytes);
    },
    error: (error) => (failure = error),
  });
  try {
    encoder.configure(config);
    for (let n = 0; n < total; n++) {
      check(signal);
      if (failure) throw failure;
      await drawFrame(ctx, project, n);
      const frame = new VideoFrame(canvas, { timestamp: Math.round((n * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      encoder.encode(frame, { keyFrame: n % (FPS * 2) === 0 });
      frame.close();
      while (encoder.encodeQueueSize > 6 && !failure) await breathe();
      onFrame(n + 1);
      if (n % 3 === 0) await breathe();
    }
    await encoder.flush();
    if (failure) throw failure;
    if (chunks.length !== total) throw new Error('Encoder dropped frames');
    return chunks;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
    canvas.width = 0;
  }
}

/** Works everywhere: stills go to FFmpeg in small batches and come back as H.264. */
async function encodeWithFFmpeg(project, ffmpeg, run, { total, onFrame, signal }) {
  const { canvas, ctx } = makeCanvas();
  const segments = [];
  const encodeBatch = async (frames, id, done) => {
    for (let i = 0; i < frames.length; i++) await ffmpeg.writeFile(`${id}-${i}.jpg`, frames[i], { transfer: true });
    await run([
      '-framerate', `${FPS}`, '-i', `${id}-%d.jpg`,
      '-vf', 'scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'stillimage', '-bf', '0', '-crf', '21', ...COLOR, '-f', 'h264', `${id}.h264`,
    ]);
    segments.push(await ffmpeg.readFile(`${id}.h264`));
    await ffmpeg.deleteFile(`${id}.h264`);
    for (let i = 0; i < frames.length; i++) await ffmpeg.deleteFile(`${id}-${i}.jpg`);
    onFrame(done);
  };
  let encoding = Promise.resolve();
  try {
    for (let start = 0; start < total; start += BATCH) {
      const frames = [];
      const end = Math.min(total, start + BATCH);
      for (let n = start; n < end; n++) {
        check(signal);
        await drawFrame(ctx, project, n);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.93));
        if (!blob) throw new Error('The browser ran out of memory while drawing.');
        frames.push(new Uint8Array(await blob.arrayBuffer()));
      }
      await encoding; // one batch encodes in the worker while the next is drawn
      encoding = encodeBatch(frames, `b${start}`, end);
      encoding.catch(() => {});
    }
    await encoding;
    return segments;
  } finally {
    canvas.width = 0;
  }
}

/* ---------- public API ---------- */
async function inspect(blob) {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.onloadedmetadata = () => resolve({ duration: video.duration, width: video.videoWidth, height: video.videoHeight });
      video.onerror = () => reject(new Error('unreadable'));
      setTimeout(() => reject(new Error('timeout')), 8000);
      video.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function explain(error) {
  const text = `${error?.message ?? error}`;
  if (/memory|allocation|RangeError|out of bounds|Aborted/i.test(text)) return 'This device ran out of memory. Try fewer photos or shorter durations, close other tabs, or use Record instead.';
  if (/^FFmpeg stopped/.test(text)) return 'The video engine stopped unexpectedly. Try again, or use Record instead.';
  return text || 'Something went wrong while making the video.';
}

/**
 * Renders the whole project to an MP4: every frame is drawn by number, encoded to
 * H.264, and joined with AAC audio by FFmpeg.wasm. Never depends on real time.
 */
export async function exportVideo(project, audio, { onProgress, signal, forceFFmpeg = false }) {
  const { timeline, photos } = project;
  if (!photos.length) throw new Error('Add at least one photo first.');
  const total = frameCount(timeline, FPS);
  const duration = total / FPS;

  onProgress('Checking photos', 0);
  await loadFonts(JSON.stringify([project.settings, photos.map((p) => p.caption)]));
  for (const photo of photos) {
    check(signal);
    await imageCache.ensure([photo.id]).catch(() => {
      throw new Error(`“${photo.filename}” can’t be read any more. Remove it, add it again, then export.`);
    });
  }

  return withFFmpeg({ signal, onLoad: (p) => onProgress('Loading video engine', p * 0.06) }, async (ffmpeg, run) => {
    let soundtrack = null;
    if (audio.file && !audio.muted && audio.volume > 0) {
      onProgress('Mixing music', 0.06);
      soundtrack = await renderSoundtrack(audio, duration).catch(() => {
        throw new Error('The music file couldn’t be decoded. Choose another track or remove it.');
      });
    }
    const options = { total, signal, onFrame: (n) => onProgress('Drawing frames', 0.07 + 0.86 * (n / total)) };

    const mux = async (parts) => {
      onProgress('Finishing MP4', 0.94);
      await ffmpeg.writeFile('video.h264', new Uint8Array(await new Blob(parts).arrayBuffer()), { transfer: true });
      if (soundtrack) await ffmpeg.writeFile('music.wav', soundtrack);
      await run([
        '-framerate', `${FPS}`, '-f', 'h264', '-i', 'video.h264',
        ...(soundtrack ? ['-i', 'music.wav', '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '192k'] : []),
        // Raw H.264 carries no reliable timing, so stamp every frame at exactly 1/30 s.
        // (TB is the stream's own time base; setting time_base here is ignored by newer builds.)
        '-c:v', 'copy', '-bsf:v', `setts=ts=N/${FPS}/TB:duration=1/${FPS}/TB`, '-video_track_timescale', '30000',
        '-movflags', '+faststart', 'out.mp4',
      ]);
      return new Blob([await ffmpeg.readFile('out.mp4')], { type: 'video/mp4' });
    };
    const valid = async (blob) => {
      const info = await inspect(blob).catch(() => null);
      return info ? Math.abs(info.duration - duration) < 0.5 && info.width === WIDTH : null;
    };

    let blob = null;
    let encoder = 'device';
    const config = forceFFmpeg ? null : await deviceEncoderConfig();
    if (config) {
      try {
        blob = await mux(await encodeOnDevice(project, config, options));
        if ((await valid(blob)) === false) blob = null;
      } catch (error) {
        if (signal?.aborted) throw error;
        console.warn('Device encoder failed, using FFmpeg instead:', error);
        blob = null;
      }
    }
    if (!blob) {
      encoder = 'ffmpeg';
      blob = await mux(await encodeWithFFmpeg(project, ffmpeg, run, options));
    }
    onProgress('Done', 1);
    return { blob, size: blob.size, duration, width: WIDTH, height: HEIGHT, format: 'mp4', encoder };
  });
}

/** Picks the best recording format this browser offers, preferring real MP4. */
export function pickRecordingType(hasAudio) {
  if (typeof MediaRecorder === 'undefined') return null;
  const types = [
    ['video/mp4;codecs=avc1.640028', ',mp4a.40.2'],
    ['video/mp4;codecs=avc1.42E028', ',mp4a.40.2'],
    ['video/webm;codecs=h264', ',opus'],
    ['video/mp4', ''],
    ['video/webm;codecs=vp8', ',opus'],
    ['video/webm;codecs=vp9', ',opus'],
    ['video/webm', ''],
  ].map(([video, sound]) => video + (hasAudio ? sound : ''));
  return types.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
}

/**
 * Turns whatever MediaRecorder produced into a standard H.264/AAC MP4.
 * If that fails, returns the untouched recording, labelled as what it really is.
 */
export async function finishRecording(recording, seconds, { onProgress, signal }) {
  const native = /mp4/.test(recording.type) ? 'mp4' : 'webm';
  const describe = async (blob, format, note = '') => {
    const info = await inspect(blob).catch(() => null);
    return {
      blob,
      size: blob.size,
      format,
      note,
      duration: Number.isFinite(info?.duration) ? info.duration : seconds,
      width: info?.width || WIDTH,
      height: info?.height || HEIGHT,
      encoder: 'recording',
    };
  };
  try {
    return await withFFmpeg({ signal, onLoad: (p) => onProgress(p * 0.2) }, async (ffmpeg, run, log) => {
      await ffmpeg.writeFile(`in.${native}`, new Uint8Array(await recording.arrayBuffer()), { transfer: true });
      ffmpeg.on('log', ({ message }) => {
        const at = message.match(/time=(\d+):(\d+):([\d.]+)/);
        if (at) onProgress(0.2 + 0.78 * Math.min(1, (at[1] * 3600 + at[2] * 60 + Number(at[3])) / seconds));
      });
      await ffmpeg.exec(['-hide_banner', '-i', `in.${native}`]); // lists the streams, then exits
      check(signal);
      const streams = log.join('\n');
      const h264 = /Video: h264/.test(streams);
      const aac = /Audio: aac/.test(streams);
      await run([
        '-i', `in.${native}`,
        ...(h264 ? ['-c:v', 'copy'] : ['-vf', `fps=${FPS},scale=${WIDTH}:${HEIGHT}`, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '21', '-pix_fmt', 'yuv420p']),
        ...(aac ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k']),
        '-movflags', '+faststart', 'out.mp4',
      ]);
      const blob = new Blob([await ffmpeg.readFile('out.mp4')], { type: 'video/mp4' });
      if (blob.size < 1000) throw new Error('Empty output');
      return describe(blob, 'mp4');
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    console.warn('Recording could not be converted:', error);
    const note = native === 'webm' ? 'This browser recorded a WebM file and it couldn’t be converted to MP4 here. Try Export MP4, which uses a different method.' : '';
    return describe(recording, native, note);
  }
}
