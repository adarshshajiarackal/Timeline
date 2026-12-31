import TemplateCanvas from '../components/TemplateCanvas.jsx';
import { HEIGHT, WIDTH, clamp, easeInOut, easeOut, lerp, sceneMotion, span } from '../utils/animationEngine.js';
import { aspectOf, blurred, drawCover, drawText, fitText, inkOn, rgba, typeface } from '../utils/drawing.js';
import { formatDate } from '../utils/formatUtils.js';

/** One full-screen photo with its slow camera move. Even photos push in, odd ones pull out. */
function drawShot(ctx, project, photoIndex, motion) {
  const photo = project.photos[photoIndex];
  const image = project.getImage(photo.id);
  const pushIn = photoIndex % 2 === 0;
  const zoom = pushIn ? lerp(1.02, 1.13, motion) : lerp(1.13, 1.02, motion);
  if (project.settings.photoFit === 'fit' && aspectOf(photo) > 0.62) {
    drawCover(ctx, blurred(image), 0, 0, WIDTH, HEIGHT, { zoom: 1.1 });
    ctx.fillStyle = 'rgba(8,8,10,.42)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const w = WIDTH;
    const h = w / aspectOf(photo);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, HEIGHT / 2 - h / 2, w, h);
    ctx.clip();
    drawCover(ctx, image, 0, HEIGHT / 2 - h / 2, w, h, { zoom: 1 + (zoom - 1) * 0.5 });
    ctx.restore();
    return;
  }
  // Wide photos drift sideways so more of the picture is seen.
  const drift = aspectOf(photo) > 0.75 ? 0.17 : 0.06;
  const direction = pushIn ? 1 : -1;
  drawCover(ctx, image, 0, 0, WIDTH, HEIGHT, {
    zoom,
    fx: 0.5 + direction * lerp(-drift, drift, motion),
    fy: 0.5 - direction * lerp(-0.05, 0.05, motion),
  });
}

function drawScrim(ctx, color, position) {
  const middle = position === 'center';
  const top = position === 'top';
  const g = ctx.createLinearGradient(0, top ? 0 : HEIGHT, 0, top ? 1000 : HEIGHT - 1000);
  g.addColorStop(0, rgba(color, middle ? 0.45 : 0.82));
  g.addColorStop(0.45, rgba(color, middle ? 0.4 : 0.4));
  g.addColorStop(1, rgba(color, middle ? 0.36 : 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawTitle(ctx, project, heading, message, alpha, motion, ink) {
  const face = typeface(project.settings, 'editorial');
  const title = fitText(ctx, face, heading, { size: 124, width: 860, lines: 4, leading: 1.04 });
  const sub = fitText(ctx, face, message, { size: 50, width: 760, lines: 3, leading: 1.3 });
  const total = title.height + (sub.lines.length ? 56 + sub.height : 0);
  const anchor = { top: 260, bottom: HEIGHT - 320 - total }[project.settings.textPosition] ?? (HEIGHT - total) / 2;
  ctx.save();
  ctx.translate(WIDTH / 2, anchor + total / 2);
  const scale = lerp(0.97, 1.03, motion);
  ctx.scale(scale, scale);
  drawText(ctx, title, 0, -total / 2, { color: ink, align: 'center', alpha });
  drawText(ctx, sub, 0, -total / 2 + title.height + 56, { color: ink, align: 'center', alpha: alpha * 0.82 });
  ctx.restore();
}

function drawScene(ctx, project, index, background, ink) {
  const { timeline, settings, photos, frame } = project;
  const scene = timeline.scenes[index];
  const motion = sceneMotion(timeline, index, frame.t);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (scene.type !== 'photo') {
    const opening = scene.type === 'opening';
    drawShot(ctx, project, opening ? 0 : photos.length - 1, opening ? 0 : 1);
    ctx.fillStyle = rgba(background, 0.66);
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const local = frame.t - scene.start;
    const fadeIn = index === 0 ? 1 : easeOut(span(local, scene.transition * 0.6, scene.transition * 0.6 + 0.7));
    const fadeOut = index === frame.index ? easeInOut(frame.leave) : 0;
    if (opening) drawTitle(ctx, project, settings.title || settings.openingMessage, settings.title ? settings.openingMessage : '', fadeIn * fadeOut, motion, ink);
    else drawTitle(ctx, project, settings.closingMessage, '', fadeIn * fadeOut, motion, ink);
    return;
  }

  drawShot(ctx, project, scene.photoIndex, motion);
  const photo = photos[scene.photoIndex];
  const captionText = settings.showCaptions ? photo.caption.trim() : '';
  const dateText = settings.showDates ? formatDate(photo.date) : '';
  if (!captionText && !dateText) return;
  drawScrim(ctx, background, settings.textPosition);
  const face = typeface(settings, 'editorial');
  const plain = typeface({ ...settings, fontStyle: settings.fontStyle === 'auto' ? 'modern' : settings.fontStyle }, 'modern');
  const caption = fitText(ctx, face, captionText, { size: 78, width: 900, lines: 3, leading: 1.08 });
  const date = fitText(ctx, plain, dateText, { size: 34, width: 900, lines: 1 });
  const total = caption.height + (caption.lines.length ? 26 : 0) + date.height;
  const y = { top: 190, center: (HEIGHT - total) / 2 }[settings.textPosition] ?? HEIGHT - 260 - total;
  const local = frame.t - scene.start;
  const delay = scene.transition * 0.5;
  const a = index === 0 ? 1 : easeOut(span(local, delay, delay + 0.6));
  const b = index === 0 ? 1 : easeOut(span(local, delay + 0.12, delay + 0.72));
  drawText(ctx, date, 90, y + (1 - a) * 18, { color: ink, alpha: a * 0.85 });
  drawText(ctx, caption, 90, y + date.height + 26 + (1 - b) * 26, { color: ink, alpha: b });
}

function draw(ctx, project) {
  const { settings, frame } = project;
  const background = settings.backgroundColor ?? cinematic.background;
  const ink = inkOn(background);
  if (frame.enter < 1 && frame.index > 0) {
    drawScene(ctx, project, frame.index - 1, background, ink);
    // Crossfade the whole incoming scene, text included.
    const layer = crossfadeLayer(ctx);
    drawScene(layer.ctx, project, frame.index, background, ink);
    ctx.globalAlpha = clamp(easeInOut(frame.enter));
    ctx.drawImage(layer.canvas, 0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
  } else {
    drawScene(ctx, project, frame.index, background, ink);
  }
}

const layers = new WeakMap();
function crossfadeLayer(ctx) {
  let layer = layers.get(ctx.canvas);
  if (!layer || layer.canvas.width !== ctx.canvas.width) {
    const canvas = document.createElement('canvas');
    canvas.width = ctx.canvas.width;
    canvas.height = ctx.canvas.height;
    layer = { canvas, ctx: canvas.getContext('2d') };
    layer.ctx.scale(canvas.width / WIDTH, canvas.height / HEIGHT);
    layer.ctx.imageSmoothingQuality = 'high';
    layers.set(ctx.canvas, layer);
  }
  return layer;
}

export const cinematic = {
  id: 'cinematic',
  name: 'Cinematic',
  description: 'Full-screen photos with slow camera moves and crossfades.',
  background: '#0C0C0E',
  lookback: 1,
  draw,
};

export default function Cinematic(props) {
  return <TemplateCanvas template={cinematic} {...props} />;
}
