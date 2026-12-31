import { sceneIndexAt } from './timelineUtils.js';

/**
 * The animation engine is a pure function of time: the same project and the same
 * second always give the same picture. Preview, recording and MP4 export all call
 * renderFrame(), so they cannot drift apart.
 */
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;

export const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const span = (v, from, to) => clamp((v - from) / (to - from || 1e-6));
export const easeOut = (t) => 1 - (1 - t) ** 3;
export const easeInOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOutBack = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** Stable pseudo-random numbers from a string, so "random" rotations never change. */
export function seeded(key) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where we are at a given second: which scene, how far in, how far through its entrance. */
export function getFrameState(timeline, time) {
  const t = clamp(time, 0, Math.max(0, timeline.duration - 1e-4));
  const index = sceneIndexAt(timeline, t);
  const scene = timeline.scenes[index];
  const local = t - scene.start;
  const next = timeline.scenes[index + 1];
  return {
    t,
    index,
    scene,
    local,
    enter: scene.transition ? clamp(local / scene.transition) : 1,
    progress: clamp(local / scene.duration),
    // Goes 1 -> 0 over the final moments, for titles that leave before the next scene.
    leave: next ? clamp((scene.duration - local) / 0.45) : 1,
  };
}

/** Progress of any scene through its whole visible life, including the next scene's transition. */
export function sceneMotion(timeline, index, t) {
  const scene = timeline.scenes[index];
  const tail = timeline.scenes[index + 1]?.transition ?? 0;
  return clamp((t - scene.start) / (scene.duration + tail));
}

/** Photo ids that must be decoded to draw the frame at `time` faithfully. */
export function photoIdsNear(project, time, ahead = 1) {
  const { timeline, template } = project;
  const at = sceneIndexAt(timeline, time);
  const ids = [];
  for (let i = at - template.lookback; i <= at + ahead; i++) {
    if (timeline.scenes[i]?.type === 'photo') ids.push(timeline.scenes[i].id);
  }
  const { photos } = project;
  if (timeline.scenes[at]?.type === 'opening' && photos[0]) ids.push(photos[0].id);
  if (timeline.scenes[at]?.type === 'closing' && photos.length) ids.push(photos.at(-1).id);
  return [...new Set(ids)];
}

const FULL = { x: 0, y: 0, w: WIDTH };

/**
 * project: { template, timeline, photos, settings }
 * getImage: (photoId) => CanvasImageSource | null
 * view: optional crop, only used by the landing page
 */
export function renderFrame(ctx, project, getImage, time, view = FULL) {
  const { template, timeline } = project;
  ctx.save();
  const scale = ctx.canvas.width / view.w;
  ctx.setTransform(scale, 0, 0, scale, -view.x * scale, -view.y * scale);
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (!timeline.scenes.length) {
    ctx.fillStyle = '#F6F6F4';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  } else {
    template.draw(ctx, { ...project, getImage, frame: getFrameState(timeline, time) });
  }
  ctx.restore();
}
