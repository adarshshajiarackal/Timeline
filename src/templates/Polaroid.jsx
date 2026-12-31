import TemplateCanvas from '../components/TemplateCanvas.jsx';
import { HEIGHT, WIDTH, clamp, easeInOut, easeOut, lerp, seeded } from '../utils/animationEngine.js';
import { aspectOf, drawCover, drawShadow, drawText, drawTicks, fitText, inkOn, paperGrain, typeface } from '../utils/drawing.js';
import { formatDate } from '../utils/formatUtils.js';

const STACK = 6;
const CENTER_Y = 890;
const BORDER = 38;
const FOOT = 176;
const PAPER = '#FDFCF8';
const INK = '#2B2A2C';

/** Resting pose of a card. Seeded by scene, so a photo always lies the same way. */
function pose(scene) {
  const rnd = seeded(scene.id);
  const side = scene.index % 2 ? 1 : -1;
  return {
    angle: side * (1.4 + rnd() * 3.6),
    x: (rnd() - 0.5) * 70,
    y: (rnd() - 0.5) * 60,
    side,
  };
}

function cardSize(photo) {
  const aspect = photo ? clamp(aspectOf(photo), 0.78, 1.3) : 0.86;
  const w = aspect < 1 ? 900 * aspect : 820;
  return { w, h: w / aspect };
}

function drawCard(ctx, scene, project) {
  const { photos, settings, getImage } = project;
  const face = typeface(settings, 'handwritten');
  const photo = scene.type === 'photo' ? photos[scene.photoIndex] : null;
  const { w, h } = cardSize(photo);
  const fw = w + BORDER * 2;
  const fh = h + BORDER + FOOT;
  const x = -fw / 2;
  const y = -fh / 2;

  ctx.fillStyle = PAPER;
  ctx.fillRect(x, y, fw, fh);
  ctx.strokeStyle = 'rgba(60,45,30,.14)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, fw, fh);

  if (photo) {
    drawCover(ctx, getImage(photo.id), x + BORDER, y + BORDER, w, h, { fy: 0.42 });
  } else {
    // Title cards are undeveloped film.
    const film = ctx.createLinearGradient(0, y, 0, y + h);
    film.addColorStop(0, '#2A2C31');
    film.addColorStop(1, '#17181B');
    ctx.fillStyle = film;
    ctx.fillRect(x + BORDER, y + BORDER, w, h);
    const heading = scene.type === 'opening' ? settings.title || settings.openingMessage : settings.closingMessage;
    const title = fitText(ctx, face, heading, { size: 116, width: w - 110, lines: 5, leading: 1.02 });
    drawText(ctx, title, 0, y + BORDER + h / 2 - title.height / 2, { color: '#F6F1E6', align: 'center' });
  }
  ctx.strokeStyle = 'rgba(0,0,0,.16)';
  ctx.strokeRect(x + BORDER, y + BORDER, w, h);

  // Handwriting on the frame.
  const onFrame = !photo || ['auto', 'center'].includes(settings.textPosition);
  if (!onFrame) return;
  const captionText = photo ? (settings.showCaptions ? photo.caption : '') : scene.type === 'opening' && settings.title ? settings.openingMessage : '';
  const dateText = photo && settings.showDates ? formatDate(photo.date) : '';
  const caption = fitText(ctx, face, captionText, { size: 58, width: w - 20, lines: 1 });
  const date = fitText(ctx, face, dateText, { size: caption.lines.length ? 42 : 58, width: w - 20, lines: 1 });
  const top = y + BORDER + h + (FOOT - caption.height - date.height) / 2;
  drawText(ctx, caption, 0, top, { color: INK, align: 'center' });
  drawText(ctx, date, 0, top + caption.height, { color: caption.lines.length ? '#77706A' : INK, align: 'center' });
}

function draw(ctx, project) {
  const { timeline, settings, photos, frame } = project;
  const { scenes } = timeline;
  const background = settings.backgroundColor ?? polaroid.background;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (background !== '#FFFFFF') paperGrain(ctx, WIDTH, HEIGHT, 0.35);

  const enter = easeOut(frame.enter);
  for (let i = Math.max(0, frame.index - STACK); i <= frame.index; i++) {
    const scene = scenes[i];
    const rest = pose(scene);
    const { w, h } = cardSize(scene.type === 'photo' ? photos[scene.photoIndex] : null);
    const fw = w + BORDER * 2;
    const fh = h + BORDER + FOOT;
    const current = i === frame.index;
    // How far down the pile this card is, moving smoothly as a new one lands.
    const depth = current ? 0 : frame.index - i - 1 + enter;
    const lift = current ? 1 - enter : 0;
    const hold = current ? frame.progress : 1;
    const drop = easeInOut(clamp(depth - (STACK - 1)));

    ctx.save();
    ctx.globalAlpha = 1 - drop;
    ctx.translate(
      WIDTH / 2 + rest.x * (1 + depth * 0.35) + lift * rest.side * 980,
      CENTER_Y + rest.y * (1 + depth * 0.35) + lift * 460
    );
    ctx.rotate(((rest.angle * (1 + depth * 0.22) + lift * rest.side * 16) * Math.PI) / 180);
    const scale = 1 + hold * 0.016 - depth * 0.018 + lift * 0.1;
    ctx.scale(scale, scale);
    drawShadow(ctx, -fw / 2, -fh / 2 + lerp(16, 60, lift), fw, fh, lerp(40, 80, lift), lerp(0.34, 0.2, lift));
    drawCard(ctx, scene, project);
    ctx.restore();
  }

  const ink = inkOn(background);
  if (settings.textPosition === 'top' || settings.textPosition === 'bottom') {
    const face = typeface(settings, 'handwritten');
    const label = (scene, alpha) => {
      if (scene?.type !== 'photo') return;
      const photo = photos[scene.photoIndex];
      const caption = fitText(ctx, face, settings.showCaptions ? photo.caption : '', { size: 64, width: 900, lines: 1 });
      const date = fitText(ctx, face, settings.showDates ? formatDate(photo.date) : '', { size: 46, width: 900, lines: 1 });
      const top = settings.textPosition === 'top' ? 170 : 1530;
      drawText(ctx, caption, WIDTH / 2, top, { color: ink, align: 'center', alpha });
      drawText(ctx, date, WIDTH / 2, top + caption.height, { color: ink, align: 'center', alpha: alpha * 0.7 });
    };
    label(scenes[frame.index - 1], 1 - clamp(frame.enter * 2));
    label(frame.scene, clamp(frame.enter * 2 - 1));
  }

  const at = (scene, fallback) => scene?.photoIndex ?? fallback;
  const position = lerp(
    at(scenes[frame.index - 1], frame.scene.type === 'closing' ? photos.length - 1 : -1),
    at(frame.scene, frame.scene.type === 'closing' ? photos.length : -1),
    enter
  );
  drawTicks(ctx, { count: photos.length, position, cx: WIDTH / 2, y: 1740, width: 860, color: ink, accent: '#E34B36' });
}

export const polaroid = {
  id: 'polaroid',
  name: 'Polaroid',
  description: 'Instant prints land one by one on a growing pile.',
  background: '#EFEAE1',
  lookback: STACK,
  draw,
};

export default function Polaroid(props) {
  return <TemplateCanvas template={polaroid} {...props} />;
}
