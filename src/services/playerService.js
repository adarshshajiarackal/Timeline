import { WIDTH, HEIGHT, photoIdsNear, renderFrame } from '../utils/animationEngine.js';
import { sceneIndexAt } from '../utils/timelineUtils.js';
import { getProject, useEditorStore } from '../store/editorStore.js';
import { MusicPlayer } from './audioService.js';
import { imageCache } from './imageService.js';

/**
 * Owns the playhead. Runs outside React so 60 updates a second never cause a re-render;
 * the store only hears about play/pause and scene changes.
 */
class Player {
  time = 0;
  playing = false;
  music = new MusicPlayer();
  surfaces = [];
  listeners = new Set();
  onEnd = null;

  constructor() {
    imageCache.onLoad(() => !this.playing && this.requestDraw());
    let last = {};
    useEditorStore.subscribe((s) => {
      if (s.photos !== last.photos) imageCache.sync(s.photos);
      if (s.photos !== last.photos || s.settings !== last.settings || s.templateId !== last.templateId) {
        this.time = Math.min(this.time, this.duration);
        this.requestDraw();
      }
      if (this.playing && s.audio.url !== last.audio?.url) {
        this.music.stop();
        this.music.start(s.audio, this.time, this.duration, s.playback.monitorMuted);
      }
      last = s;
    });
  }

  get duration() {
    return getProject().timeline.duration;
  }

  /** The most recently attached canvas is the one drawn to. Returns a detach function. */
  attach(canvas) {
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const surface = { ctx: canvas.getContext('2d', { alpha: false }) };
    this.surfaces.push(surface);
    this.draw();
    return () => {
      this.surfaces = this.surfaces.filter((s) => s !== surface);
      this.requestDraw();
    };
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.time, this.duration);
    return () => this.listeners.delete(listener);
  }

  requestDraw() {
    this.queued ??= requestAnimationFrame(() => {
      this.queued = null;
      if (!this.playing) this.draw();
    });
  }

  draw() {
    const project = getProject();
    imageCache.ensure(photoIdsNear(project, this.time, this.playing ? 2 : 1)).catch(() => {});
    const surface = this.surfaces.at(-1);
    if (surface) renderFrame(surface.ctx, project, imageCache.get, this.time);
    const { playback, setPlayback } = useEditorStore.getState();
    const sceneIndex = sceneIndexAt(project.timeline, this.time);
    if (project.timeline.scenes.length && playback.sceneIndex !== sceneIndex) setPlayback({ sceneIndex });
    this.listeners.forEach((fn) => fn(this.time, project.timeline.duration));
  }

  play() {
    if (this.playing || !this.duration) return;
    if (this.time >= this.duration - 0.05) this.time = 0;
    const { audio, playback, setPlayback } = useEditorStore.getState();
    this.playing = true;
    setPlayback({ playing: true });
    this.music.start(audio, this.time, this.duration, playback.monitorMuted);
    let before = performance.now();
    const tick = (now) => {
      if (!this.playing) return;
      // Cap long gaps (hidden tab) so the video resumes instead of leaping ahead.
      this.time += Math.min(0.25, Math.max(0, now - before) / 1000);
      before = now;
      const state = useEditorStore.getState();
      const ended = this.time >= this.duration;
      if (ended) this.time = this.duration;
      this.music.sync(state.audio, this.time, this.duration, state.playback.monitorMuted);
      this.draw();
      if (ended) {
        this.pause();
        this.onEnd?.();
      } else this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.music.stop();
    useEditorStore.getState().setPlayback({ playing: false });
  }

  toggle() {
    this.playing ? this.pause() : this.play();
  }

  seek(time) {
    this.time = Math.min(this.duration, Math.max(0, time));
    if (this.playing) {
      const { audio, playback } = useEditorStore.getState();
      this.music.start(audio, this.time, this.duration, playback.monitorMuted);
    }
    this.draw();
  }

  /** Jumps to the moment a scene has fully arrived, so the photo is actually visible. */
  seekScene(index) {
    const { scenes } = getProject().timeline;
    const scene = scenes[Math.min(scenes.length - 1, Math.max(0, index))];
    if (scene) this.seek(scene.start + (this.playing ? 0 : Math.min(scene.duration * 0.7, scene.transition + 0.8)));
  }

  seekPhoto(id) {
    this.seekScene(getProject().timeline.scenes.findIndex((s) => s.id === id));
  }
}

export const player = new Player();
