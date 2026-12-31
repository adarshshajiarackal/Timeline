/** Music level at a given second. Used live in the preview and offline in the export. */
export function gainAt(time, duration, { volume, muted, fadeIn, fadeOut }) {
  if (muted) return 0;
  const rise = fadeIn > 0 ? Math.min(1, time / fadeIn) : 1;
  const fall = fadeOut > 0 ? Math.min(1, Math.max(0, duration - time) / fadeOut) : 1;
  return volume * Math.max(0, rise) * fall;
}

export const AUDIO_LIMIT = 40 * 1024 * 1024;

export async function readAudioFile(file) {
  if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|aac|wav|ogg|oga|flac|opus)$/i.test(file.name)) throw new Error(`${file.name} isn’t an audio file.`);
  if (file.size > AUDIO_LIMIT) throw new Error(`${file.name} is too large. Choose a track under 40 MB.`);
  const url = URL.createObjectURL(file);
  try {
    const length = await new Promise((resolve, reject) => {
      const probe = new Audio();
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => resolve(probe.duration);
      probe.onerror = () => reject(new Error(`${file.name} can’t be played by this browser. Try an MP3 or M4A.`));
      probe.src = url;
    });
    return { file, name: file.name, length: Number.isFinite(length) ? length : 0 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Plays the chosen track in step with the video, through Web Audio so it can also be recorded. */
export class MusicPlayer {
  constructor() {
    this.element = null;
    this.context = null;
  }

  /** Must first run inside a click so browsers allow sound. */
  setup() {
    if (this.context) {
      this.context.resume();
      return;
    }
    const Context = window.AudioContext ?? window.webkitAudioContext;
    this.context = new Context();
    this.element = new Audio();
    this.element.loop = true;
    this.element.preload = 'auto';
    this.level = this.context.createGain();
    this.monitor = this.context.createGain();
    this.context.createMediaElementSource(this.element).connect(this.level);
    this.level.connect(this.monitor).connect(this.context.destination);
    this.context.resume();
  }

  /** A stream of the music for MediaRecorder, unaffected by muting the preview. */
  stream() {
    this.tap ??= this.context.createMediaStreamDestination();
    this.level.connect(this.tap);
    return this.tap.stream;
  }

  start(audio, time, duration, monitorMuted) {
    if (!audio.url) return;
    this.setup();
    if (this.url !== audio.url) {
      this.url = audio.url;
      this.element.src = audio.url;
    }
    this.sync(audio, time, duration, monitorMuted);
    this.element.currentTime = audio.length ? time % audio.length : 0;
    this.element.play().catch(() => {});
  }

  sync(audio, time, duration, monitorMuted) {
    if (!this.context || !audio.url) return;
    this.level.gain.value = gainAt(time, duration, audio);
    this.monitor.gain.value = monitorMuted ? 0 : 1;
  }

  stop() {
    this.element?.pause();
  }
}

/** Mixes the music to exactly the length of the video and returns it as WAV bytes. */
export async function renderSoundtrack(audio, duration) {
  const Offline = window.OfflineAudioContext ?? window.webkitOfflineAudioContext;
  const rate = 44100;
  const context = new Offline(2, Math.max(1, Math.ceil(duration * rate)), rate);
  const buffer = await context.decodeAudioData(await audio.file.arrayBuffer());
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const gain = context.createGain();
  // Same curve as the live preview, sampled 20 times a second.
  const points = Math.max(2, Math.ceil(duration * 20) + 1);
  const curve = Float32Array.from({ length: points }, (_, i) => gainAt((i / (points - 1)) * duration, duration, audio));
  gain.gain.setValueCurveAtTime(curve, 0, duration);
  source.connect(gain).connect(context.destination);
  source.start();
  const mix = await context.startRendering();

  const left = mix.getChannelData(0);
  const right = mix.getChannelData(1);
  const bytes = new ArrayBuffer(44 + mix.length * 4);
  const view = new DataView(bytes);
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + mix.length * 4, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, mix.length * 4, true);
  const samples = new Int16Array(bytes, 44);
  for (let i = 0; i < mix.length; i++) {
    samples[i * 2] = Math.max(-1, Math.min(1, left[i])) * 32767;
    samples[i * 2 + 1] = Math.max(-1, Math.min(1, right[i])) * 32767;
  }
  return new Uint8Array(bytes);
}
