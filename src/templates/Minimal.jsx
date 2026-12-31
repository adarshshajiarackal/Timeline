import TemplateCanvas from '../components/TemplateCanvas.jsx';
import { HEIGHT, WIDTH, easeInOut, easeOut, lerp, sceneMotion, span } from '../utils/animationEngine.js';
import { aspectOf, drawCover, drawText, fitText, inkOn, rgba, typeface } from '../utils/drawing.js';
import { formatDate } from '../utils/formatUtils.js';

const MARGIN = 90;
const MAX_W = WIDTH - MARGIN * 2;
const MAX_H = 1200;

/** Photos keep their own proportions and hang from a shared baseline. */
function frameBox(photo, position) {
  const aspect = Math.max(0.6, Math.min(2.4, aspectOf(photo)));
  const w = Math.min(MAX_W, MAX_H * aspect);
  const h = w / aspect;
  const middle = position === 'top' ? 1090 : 800;
  return { x: MARGIN, y: middle - h / 2, w, h };
}

function drawPhoto(ctx, project, index, { reveal, away }) {
  const { timeline, settings, photos, frame } = project;
  const scene = timeline.scenes[index];
  const photo = photos[scene.photoIndex];
  const box = frameBox(photo, settings.textPosition);
  const motion = sceneMotion(timeline, index, frame.t);
  ctx.save();
  ctx.globalAlpha = 1 - away;
  ctx.translate(0, -away * 70);
  ctx.beginPath();
  ctx.rect(box.x, box.y + box.h * (1 - reveal), box.w, box.h * reveal);
  ctx.clip();
  drawCover(ctx, project.getImage(photo.id), box.x, box.y, box.w, box.h, {
    zoom: lerp(1.05, 1, motion) + (1 - reveal) * 0.08,
    fy: 0.45,
  });
  ctx.restore();

  const background = settings.backgroundColor ?? minimal.background;
  const over = settings.textPosition === 'center';
  const face = typeface(settings, 'modern');
  const caption = fitText(ctx, face, settings.showCaptions ? photo.caption : '', { size: 54, width: over ? box.w - 80 : MAX_W, lines: 2, leading: 1.22 });
  const date = fitText(ctx, face, settings.showDates ? formatDate(photo.date) : '', { size: 32, width: over ? box.w - 80 : MAX_W, lines: 1, leading: 1.5 });
  const total = caption.height + 12 + date.height;
  const first = index === 0;
  const a = first ? 1 : easeOut(span(frame.t - scene.start, scene.transition * 0.6, scene.transition * 0.6 + 0.5));
  const alpha = a * (1 - Math.min(1, away * 2));
  const shift = (1 - a) * 20;
  if (over) {
    if (total > 20) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(0,0,0,.34)';
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.restore();
    }
    const x = box.x + box.w / 2;
    const y = box.y + (box.h - total) / 2 + shift;
    drawText(ctx, caption, x, y, { color: '#FFFFFF', align: 'center', alpha });
    drawText(ctx, date, x, y + caption.height + 12, { color: '#FFFFFF', align: 'center', alpha: alpha * 0.85 });
    return;
  }
  const ink = inkOn(background);
  const y = (settings.textPosition === 'top' ? box.y - total - 46 : box.y + box.h + 46) + shift;
  drawText(ctx, caption, MARGIN, y, { color: ink, alpha });
  drawText(ctx, date, MARGIN, y + (caption.lines.length ? caption.height + 12 : 0), { color: ink, alpha: alpha * 0.58 });
}

function drawTitle(ctx, project, scene, alpha, ink) {
  const { settings } = project;
  const opening = scene.type === 'opening';
  const face = typeface(settings, 'modern');
  const heading = opening ? settings.title || settings.openingMessage : settings.closingMessage;
  const title = fitText(ctx, face, heading, { size: 128, width: MAX_W, lines: 5, leading: 1.08 });
  const sub = fitText(ctx, face, opening && settings.title ? settings.openingMessage : '', { size: 44, width: MAX_W - 80, lines: 3, leading: 1.4 });
  const total = title.height + (sub.lines.length ? 50 + sub.height : 0);
  const y = { top: 200, bottom: HEIGHT - 300 - total }[settings.textPosition] ?? (HEIGHT - total) / 2 - 60;
  const shift = (1 - alpha) * -24;
  drawText(ctx, title, MARGIN - 6, y + shift, { color: ink, alpha });
  drawText(ctx, sub, MARGIN, y + title.height + 50 + shift, { color: ink, alpha: alpha * 0.62 });
}

function draw(ctx, project) {
  const { timeline, settings, frame } = project;
  const background = settings.backgroundColor ?? minimal.background;
  const ink = inkOn(background);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const previous = timeline.scenes[frame.index - 1];
  const e = easeInOut(frame.enter);
  if (previous?.type === 'photo' && frame.enter < 1) drawPhoto(ctx, project, frame.index - 1, { reveal: 1, away: e });

  if (frame.scene.type === 'photo') drawPhoto(ctx, project, frame.index, { reveal: e, away: 0 });
  else {
    const fadeIn = frame.index === 0 ? 1 : easeOut(span(frame.local, frame.scene.transition * 0.7, frame.scene.transition * 0.7 + 0.6));
    drawTitle(ctx, project, frame.scene, fadeIn * easeInOut(frame.leave), ink);
  }

  // A hairline along the bottom fills over the length of the video.
  ctx.fillStyle = rgba(ink, 0.12);
  ctx.fillRect(MARGIN, 1720, MAX_W, 2);
  ctx.fillStyle = ink;
  ctx.fillRect(MARGIN, 1719, MAX_W * (frame.t / timeline.duration), 4);
}

export const minimal = {
  id: 'minimal',
  name: 'Minimal',
  description: 'Uncropped photos on white with quiet, modern type.',
  background: '#FFFFFF',
  lookback: 1,
  draw,
};

export default function Minimal(props) {
  return <TemplateCanvas template={minimal} {...props} />;
}
