import { clamp } from './animationEngine.js';

/* ---------- colour ---------- */
export function parseHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgba = (hex, a) => `rgba(${parseHex(hex).join(',')},${a})`;
export function isDark(hex) {
  const [r, g, b] = parseHex(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 < 140;
}
export const inkOn = (hex) => (isDark(hex) ? '#FFFFFF' : '#111111');

/* ---------- type ---------- */
export const FONTS = {
  modern: { label: 'Modern', family: 'Inter Variable', fallback: 'sans-serif', scale: 1, weight: 300, bold: 500 },
  editorial: { label: 'Editorial', family: 'Cormorant Garamond', fallback: 'serif', scale: 1.18, weight: 400, bold: 500 },
  handwritten: { label: 'Handwritten', family: 'Caveat', fallback: 'cursive', scale: 1.24, weight: 500, bold: 500 },
  typewriter: { label: 'Typewriter', family: 'Courier Prime', fallback: 'monospace', scale: 0.92, weight: 400, bold: 400 },
};

/** Resolves the user's font choice, falling back to what the template was designed with. */
export function typeface(settings, templateFont) {
  const font = FONTS[settings.fontStyle] ?? FONTS[templateFont];
  return {
    size: (px) => px * font.scale * settings.fontSize,
    css: (px, bold = false) =>
      `${bold ? font.bold : font.weight} ${px}px "${font.family}", "Noto Sans", ${font.fallback}`,
  };
}

export async function loadFonts(text = '') {
  if (typeof document === 'undefined' || !document.fonts) return;
  const jobs = Object.values(FONTS).flatMap((f) =>
    [...new Set([f.weight, f.bold])].map((w) => document.fonts.load(`${w} 40px "${f.family}"`, `Aa0 ${text}`))
  );
  await Promise.allSettled(jobs);
}

function wrap(ctx, text, maxWidth) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      // Break words that are wider than the line on their own (long names, URLs).
      while (ctx.measureText(word).width > maxWidth && [...word].length > 1) {
        const chars = [...word];
        let n = chars.length;
        while (n > 1 && ctx.measureText(chars.slice(0, n).join('')).width > maxWidth) n--;
        if (line) lines.push(line);
        line = '';
        lines.push(chars.slice(0, n).join(''));
        word = chars.slice(n).join('');
      }
      const candidate = line ? `${line} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) line = candidate;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

/** Wraps text and shrinks it until it fits in maxLines; only then adds an ellipsis. */
export function fitText(ctx, face, text, { size, width, lines: maxLines = 2, bold = false, leading = 1.18 }) {
  const clean = text.trim();
  if (!clean) return { lines: [], size: 0, leading: 0, height: 0, width: 0, font: '' };
  let px = face.size(size);
  const min = px * 0.55;
  let lines;
  for (;;) {
    ctx.font = face.css(px, bold);
    lines = wrap(ctx, clean, width);
    if (lines.length <= maxLines || px <= min) break;
    px *= 0.94;
  }
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…`;
  }
  return {
    lines,
    size: px,
    leading: px * leading,
    height: lines.length * px * leading,
    width: Math.max(...lines.map((l) => ctx.measureText(l).width)),
    font: ctx.font,
  };
}

/** Draws a fitted block with its top edge at y. */
export function drawText(ctx, block, x, y, { color, align = 'left', alpha = 1 } = {}) {
  if (!block.lines.length || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = block.font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  block.lines.forEach((line, i) => ctx.fillText(line, x, y + block.leading * (i + 0.5)));
  ctx.restore();
}

/* ---------- images ---------- */
export const aspectOf = (photo) => (photo.width && photo.height ? photo.width / photo.height : 0.8);

/** Fills a box with an image, cropping the overflow. fx/fy choose which part stays (0..1). */
export function drawCover(ctx, image, x, y, w, h, { zoom = 1, fx = 0.5, fy = 0.5 } = {}) {
  if (!image) {
    ctx.fillStyle = '#D9D9D4';
    ctx.fillRect(x, y, w, h);
    return;
  }
  const scale = Math.max(w / image.width, h / image.height) * zoom;
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(image, (image.width - sw) * clamp(fx), (image.height - sh) * clamp(fy), sw, sh, x, y, w, h);
}

const blurCache = new WeakMap();
/** Soft blurred copy made by downscaling; works in browsers without canvas filters. */
export function blurred(image) {
  if (!image) return null;
  let canvas = blurCache.get(image);
  if (!canvas) {
    const step = (src, w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      drawCover(g, src, 0, 0, w, h);
      return c;
    };
    canvas = step(step(step(step(image, 270, 480), 54, 96), 14, 25), 135, 240);
    blurCache.set(image, canvas);
  }
  return canvas;
}

/* ---------- shadow and paper ---------- */
const shadowSprites = new Map();
/** Shadows are pre-blurred sprites: far cheaper than shadowBlur on every frame. */
export function drawShadow(ctx, x, y, w, h, blur, alpha) {
  if (alpha <= 0) return;
  const key = Math.round(blur / 8) * 8 || 8;
  const inner = 256;
  let sprite = shadowSprites.get(key);
  if (!sprite) {
    const pad = key * 2;
    const c = document.createElement('canvas');
    c.width = c.height = inner + pad * 2;
    const g = c.getContext('2d');
    g.shadowColor = '#1b1510';
    g.shadowBlur = key * 1.6;
    g.shadowOffsetX = 5000;
    g.fillRect(pad - 5000, pad, inner, inner);
    sprite = { c, pad };
    shadowSprites.set(key, sprite);
  }
  const { c, pad } = sprite;
  // 9-slice so corners keep their softness whatever the box size.
  const edge = pad + 64;
  const mid = c.width - edge * 2;
  const xs = [[0, edge, x - pad, edge], [edge, mid, x - pad + edge, w + pad * 2 - edge * 2], [edge + mid, edge, x + w + pad - edge, edge]];
  const ys = [[0, edge, y - pad, edge], [edge, mid, y - pad + edge, h + pad * 2 - edge * 2], [edge + mid, edge, y + h + pad - edge, edge]];
  if (xs[1][3] <= 0 || ys[1][3] <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  for (const [sy, sh, dy, dh] of ys) for (const [sx, sw, dx, dw] of xs) ctx.drawImage(c, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();
}

const grainTiles = new Map();
/** Fine fibre texture laid over a flat paper colour. */
export function paperGrain(ctx, w, h, strength = 1, kind = 'fine') {
  let tile = grainTiles.get(kind);
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = tile.height = 512;
    const g = tile.getContext('2d');
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const data = g.createImageData(512, 512);
    for (let i = 0; i < data.data.length; i += 4) {
      const v = rnd();
      data.data[i] = data.data[i + 1] = data.data[i + 2] = v > 0.5 ? 255 : 0;
      data.data[i + 3] = Math.abs(v - 0.5) * 22;
    }
    g.putImageData(data, 0, 0);
    if (kind === 'fibre') {
      for (let i = 0; i < 420; i++) {
        const x = rnd() * 512;
        const y = rnd() * 512;
        const a = rnd() * Math.PI;
        const l = 4 + rnd() * 16;
        g.strokeStyle = rnd() > 0.45 ? 'rgba(90,60,30,.16)' : 'rgba(255,250,235,.3)';
        g.lineWidth = 0.6 + rnd() * 0.9;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + l * 0.5 + rnd() * 4, y + rnd() * 6, x + Math.cos(a) * l, y + Math.sin(a) * l);
        g.stroke();
      }
    }
    grainTiles.set(kind, tile);
  }
  ctx.save();
  ctx.globalAlpha *= strength;
  for (let y = 0; y < h; y += 512) for (let x = 0; x < w; x += 512) ctx.drawImage(tile, x, y);
  ctx.restore();
}

/** The TimeFrame motif: a row of ticks, one per photo, with the current one raised. */
export function drawTicks(ctx, { count, position, cx, y, width, color, accent, height = 26 }) {
  if (count < 2) return;
  const gap = Math.min(44, width / (count - 1));
  const left = cx - (gap * (count - 1)) / 2;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const near = clamp(1 - Math.abs(i - position));
    ctx.globalAlpha = 0.3 + 0.7 * near;
    ctx.fillStyle = near > 0.5 ? accent : color;
    const h = height * (1 + near * 1.1);
    ctx.fillRect(left + gap * i - 1.5, y - h, 3 + near, h);
  }
  ctx.restore();
}
