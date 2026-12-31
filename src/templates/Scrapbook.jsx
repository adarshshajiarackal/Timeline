import TemplateCanvas from '../components/TemplateCanvas.jsx';
import { HEIGHT, WIDTH, clamp, easeInOut, easeOut, easeOutBack, lerp, seeded, span } from '../utils/animationEngine.js';
import { aspectOf, drawCover, drawShadow, drawText, fitText, paperGrain, typeface } from '../utils/drawing.js';
import { formatDate } from '../utils/formatUtils.js';

const TAPES = ['#E9B95B', '#D9694F', '#7FA6A0', '#E6A9A4', '#9DAE76'];
const LAYOUTS = {
  1: [{ x: 540, y: 880, w: 820, h: 1080 }],
  2: [
    { x: 455, y: 560, w: 740, h: 780 },
    { x: 625, y: 1310, w: 740, h: 780 },
  ],
  3: [
    { x: 385, y: 400, w: 620, h: 580 },
    { x: 690, y: 905, w: 620, h: 580 },
    { x: 395, y: 1410, w: 620, h: 580 },
  ],
};
/** Empty spots on each page where stickers go, clear of the photos. */
const STICKER_SPOTS = {
  1: [[900, 210], [165, 1640], [880, 1690]],
  2: [[935, 330], [140, 1180], [160, 1650]],
  3: [[900, 330], [150, 930], [905, 1560]],
};

/** Splits photos into pages of up to three, never leaving a lone photo after a full page. */
export function paginate(count) {
  const sizes = [];
  let left = count;
  while (left > 0) {
    const n = left === 4 ? 2 : Math.min(3, left);
    sizes.push(n);
    left -= n;
  }
  return sizes;
}

function pageOf(count, photoIndex) {
  let start = 0;
  const sizes = paginate(count);
  for (let page = 0; page < sizes.length; page++) {
    if (photoIndex < start + sizes[page]) return { page, start, size: sizes[page], slot: photoIndex - start };
    start += sizes[page];
  }
  return { page: 0, start: 0, size: 1, slot: 0 };
}

/* ---------- decorations ---------- */
function drawTape(ctx, x, y, w, angle, color) {
  const h = 54;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h / 2);
  for (let i = 1; i <= 6; i++) ctx.lineTo(w / 2 + (i % 2 ? 7 : 0), -h / 2 + (h * i) / 6);
  ctx.lineTo(-w / 2, h / 2);
  for (let i = 5; i >= 0; i--) ctx.lineTo(-w / 2 - (i % 2 ? 7 : 0), -h / 2 + (h * i) / 6);
  ctx.closePath();
  ctx.globalAlpha *= 0.82;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.clip();
  ctx.globalAlpha *= 0.32;
  ctx.fillStyle = '#FFFFFF';
  for (let sx = -w / 2 - h; sx < w / 2; sx += 26) {
    ctx.beginPath();
    ctx.moveTo(sx, h / 2);
    ctx.lineTo(sx + h, -h / 2);
    ctx.lineTo(sx + h + 9, -h / 2);
    ctx.lineTo(sx + 9, h / 2);
    ctx.fill();
  }
  ctx.restore();
}

const petal = (ctx, n, inner, outer) => {
  ctx.beginPath();
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? inner : outer;
    ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
};
const STICKERS = [
  // star
  (ctx) => (petal(ctx, 5, 30, 66), ['#F0B43C']),
  // heart
  (ctx) => {
    ctx.beginPath();
    ctx.moveTo(0, 56);
    ctx.bezierCurveTo(-88, -4, -58, -70, 0, -26);
    ctx.bezierCurveTo(58, -70, 88, -4, 0, 56);
    ctx.closePath();
    return ['#E34B36'];
  },
  // flower
  (ctx) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.moveTo(Math.cos(a) * 36 + 25, Math.sin(a) * 36);
      ctx.arc(Math.cos(a) * 36, Math.sin(a) * 36, 25, 0, Math.PI * 2);
    }
    ctx.moveTo(40, 0);
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    return ['#F4EEE2', '#F0B43C'];
  },
  // sun
  (ctx) => (petal(ctx, 12, 46, 68), ['#E8824A', '#F6C763']),
  // leaf
  (ctx) => {
    ctx.beginPath();
    ctx.moveTo(0, -72);
    ctx.quadraticCurveTo(64, -10, 0, 72);
    ctx.quadraticCurveTo(-64, -10, 0, -72);
    ctx.closePath();
    return ['#6F8F5E'];
  },
];

function drawSticker(ctx, kind, x, y, angle, scale) {
  if (scale <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  const [fill, core] = STICKERS[kind](ctx);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(50,35,20,.16)';
  ctx.lineWidth = 24;
  ctx.stroke();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 19;
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fill();
  if (core) {
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fillStyle = core;
    ctx.fill();
  }
  ctx.restore();
}

function drawPaper(ctx, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  paperGrain(ctx, WIDTH, HEIGHT, 1, 'fibre');
}

/* ---------- photo print and label ---------- */
function drawPrint(ctx, project, photoIndex, slot, land, settle, reveal) {
  const photo = project.photos[photoIndex];
  const { settings } = project;
  const rnd = seeded(`${photo.id}:scrap`);
  const side = photoIndex % 2 ? 1 : -1;
  const angle = side * (1.5 + rnd() * 3.5);
  const aspect = clamp(aspectOf(photo), 0.75, 1.5);
  const scaleBox = Math.min(slot.w / aspect, slot.h);
  const h = scaleBox;
  const w = h * aspect;
  const m = 20;

  ctx.save();
  ctx.translate(slot.x, slot.y - (1 - land) * 120);
  ctx.rotate(((angle + (1 - land) * side * 13) * Math.PI) / 180);
  const s = (1 + (1 - land) * 0.42) * lerp(1.07, 1, settle);
  ctx.scale(s, s);
  ctx.globalAlpha *= clamp(land * 2.2);
  drawShadow(ctx, -w / 2 - m, -h / 2 - m + lerp(60, 12, land), w + m * 2, h + m * 2, lerp(72, 24, land), lerp(0.2, 0.36, land));
  ctx.fillStyle = '#FFFDF8';
  ctx.fillRect(-w / 2 - m, -h / 2 - m, w + m * 2, h + m * 2);
  drawCover(ctx, project.getImage(photo.id), -w / 2, -h / 2, w, h, { fy: 0.42 });
  const color = TAPES[photoIndex % TAPES.length];
  if (rnd() > 0.45) drawTape(ctx, (rnd() - 0.5) * 80, -h / 2 - m, 210, (rnd() - 0.5) * 0.2, color);
  else {
    drawTape(ctx, -w / 2 - 4, -h / 2 - 4, 170, -0.75, color);
    drawTape(ctx, w / 2 + 4, -h / 2 - 4, 170, 0.75, color);
  }

  const face = typeface(settings, 'handwritten');
  const caption = fitText(ctx, face, settings.showCaptions ? photo.caption : '', { size: 56, width: Math.min(560, w - 30), lines: 2, leading: 1 });
  const date = fitText(ctx, face, settings.showDates ? formatDate(photo.date) : '', { size: caption.lines.length ? 38 : 48, width: 520, lines: 1 });
  if (reveal > 0 && (caption.lines.length || date.lines.length)) {
    const lw = Math.max(caption.width, date.width) + 64;
    const lh = caption.height + date.height + 34;
    const ly = { top: -h / 2 + 24, center: -lh / 2 }[settings.textPosition] ?? h / 2 + m - lh / 2 - 8;
    ctx.rotate((-angle * 0.55 * Math.PI) / 180);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-lw / 2 - 40, ly - 40, (lw + 80) * reveal, lh + 80);
    ctx.clip();
    drawShadow(ctx, -lw / 2, ly + 5, lw, lh, 12, 0.28);
    ctx.fillStyle = '#FBF4E4';
    ctx.fillRect(-lw / 2, ly, lw, lh);
    drawText(ctx, caption, 0, ly + 17, { color: '#2F2A26', align: 'center' });
    drawText(ctx, date, 0, ly + 17 + caption.height, { color: '#8A5A44', align: 'center' });
    ctx.restore();
  }
  ctx.restore();
}

function drawPhotoPage(ctx, project, photoIndex, live, paper) {
  const { photos, frame } = project;
  const info = pageOf(photos.length, photoIndex);
  const layout = LAYOUTS[info.size];
  drawPaper(ctx, paper);
  const transition = frame.scene.transition;
  const first = info.slot === 0;
  // On a fresh page the photo waits for the page to arrive.
  const delay = first && frame.index > 0 ? transition * 0.6 : 0;
  const time = live ? frame.local - delay : 99;
  const landTime = Math.max(0.01, transition * 1.1);
  const land = !live || frame.index === 0 ? 1 : easeOut(clamp(time / landTime));

  STICKER_SPOTS[info.size].forEach(([x, y], i) => {
    const rnd = seeded(`page${info.page}-${i}`);
    const pop = first && live && frame.index > 0 ? easeOutBack(span(time, 0.2 + i * 0.12, 0.6 + i * 0.12)) : 1;
    drawSticker(ctx, (info.page * 3 + i) % STICKERS.length, x, y, (rnd() - 0.5) * 0.7, pop * (0.95 + rnd() * 0.4));
  });
  for (let slot = 0; slot < info.slot; slot++) {
    const settle = slot === info.slot - 1 && live ? easeInOut(frame.enter) : 1;
    drawPrint(ctx, project, info.start + slot, layout[slot], 1, settle, 1);
  }
  const reveal = !live || frame.index === 0 ? 1 : easeInOut(span(time, landTime * 0.7, landTime * 0.7 + 0.45));
  drawPrint(ctx, project, photoIndex, layout[info.slot], land, 0, reveal);
}

function drawTitlePage(ctx, project, scene, paper) {
  const { settings, photos } = project;
  const opening = scene.type === 'opening';
  drawPaper(ctx, paper);
  const face = typeface(settings, 'handwritten');
  const heading = opening ? settings.title || settings.openingMessage : settings.closingMessage;
  const title = fitText(ctx, face, heading, { size: 132, width: 720, lines: 4, leading: 0.98 });
  const sub = fitText(ctx, face, opening && settings.title ? settings.openingMessage : '', { size: 58, width: 700, lines: 3 });
  const h = title.height + (sub.lines.length ? sub.height + 34 : 0) + 170;
  const y = { top: 260, bottom: HEIGHT - 340 - h }[settings.textPosition] ?? (HEIGHT - h) / 2 - 40;
  ctx.save();
  ctx.translate(WIDTH / 2, y + h / 2);
  ctx.rotate(opening ? -0.035 : 0.03);
  drawShadow(ctx, -440, -h / 2 + 10, 880, h, 24, 0.32);
  ctx.fillStyle = '#FBF4E4';
  ctx.fillRect(-440, -h / 2, 880, h);
  drawTape(ctx, -400, -h / 2 + 6, 190, -0.7, TAPES[opening ? 1 : 2]);
  drawTape(ctx, 400, -h / 2 + 6, 190, 0.7, TAPES[opening ? 1 : 2]);
  drawText(ctx, title, 0, -h / 2 + 88, { color: '#2F2A26', align: 'center' });
  drawText(ctx, sub, 0, -h / 2 + 88 + title.height + 34, { color: '#8A5A44', align: 'center' });
  ctx.restore();
  const base = opening ? 0 : photos.length;
  drawSticker(ctx, base % 5, 900, y - 130 > 120 ? y - 130 : y + h + 150, 0.2, 1.35);
  drawSticker(ctx, (base + 2) % 5, 170, y + h + 150, -0.25, 1.5);
  drawSticker(ctx, (base + 4) % 5, 330, y + h + 230, 0.5, 0.95);
}

function draw(ctx, project) {
  const { timeline, settings, photos, frame } = project;
  const paper = settings.backgroundColor ?? scrapbook.background;
  const page = (scene, live) =>
    scene.type === 'photo' ? drawPhotoPage(ctx, project, scene.photoIndex, live, paper) : drawTitlePage(ctx, project, scene, paper);

  const previous = timeline.scenes[frame.index - 1];
  const newPage =
    previous &&
    (frame.scene.type !== 'photo' || previous.type !== 'photo' || pageOf(photos.length, frame.scene.photoIndex).slot === 0);
  if (!newPage || frame.enter >= 1) return page(frame.scene, true);

  // The next page slides over the last one.
  const e = easeInOut(frame.enter);
  ctx.save();
  ctx.translate(-e * 260, 0);
  page(previous, false);
  ctx.restore();
  ctx.fillStyle = `rgba(30,20,10,${0.25 * e})`;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.save();
  ctx.translate((1 - e) * WIDTH, 0);
  drawShadow(ctx, 0, -100, WIDTH, HEIGHT + 200, 64, 0.5);
  ctx.beginPath();
  ctx.rect(0, 0, WIDTH, HEIGHT);
  ctx.clip();
  page(frame.scene, true);
  ctx.restore();
}

export const scrapbook = {
  id: 'scrapbook',
  name: 'Scrapbook',
  description: 'Taped prints, stickers and labels fill the page like an album.',
  background: '#D8C3A1',
  lookback: 5,
  draw,
};

export default function Scrapbook(props) {
  return <TemplateCanvas template={scrapbook} {...props} />;
}
