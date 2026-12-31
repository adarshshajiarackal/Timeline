import { useEffect, useRef } from 'react';
import { renderFrame } from '../utils/animationEngine.js';

/**
 * Small live canvas for a template. Uses thumbnails and pauses off-screen, so several
 * can sit on one page. `project` may be a value or a function returning one.
 */
export default function TemplateCanvas({ template, project, images, playing = false, time = 0, resolution = 360, className = '', label, view }) {
  const ref = useRef(null);
  const latest = useRef({});
  latest.current = { project, images, template, time, view };

  useEffect(() => {
    const canvas = ref.current;
    canvas.width = resolution;
    canvas.height = Math.round(view ? (resolution * view.h) / view.w : (resolution * 16) / 9);
    const ctx = canvas.getContext('2d', { alpha: false });
    ctx.fillStyle = '#FFFFFF';
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let visible = false;
    let raf = 0;
    let clock = latest.current.time;
    let before = 0;
    const draw = (t) => {
      const { project: p, images: i, template: tpl } = latest.current;
      const value = { ...(typeof p === 'function' ? p() : p), template: tpl };
      if (view) ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (value.timeline) renderFrame(ctx, value, i.getThumb, t, view);
      return value.timeline?.duration ?? 0;
    };
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (now - before < 30) return;
      clock += before ? Math.min(0.1, (now - before) / 1000) : 0;
      before = now;
      if (clock >= draw(clock)) clock = 0;
    };
    const update = () => {
      cancelAnimationFrame(raf);
      before = 0;
      if (!visible) return;
      if (playing && !still) raf = requestAnimationFrame(tick);
      else draw(latest.current.time);
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    observer.observe(canvas);
    const off = images.onLoad(() => visible && !(playing && !still) && draw(latest.current.time));
    return () => {
      observer.disconnect();
      off();
      cancelAnimationFrame(raf);
    };
  }, [playing, resolution, images, template, typeof project === 'function' ? null : project, time, view]);

  return <canvas ref={ref} role="img" aria-label={label ?? `${template.name} template preview`} style={view && { aspectRatio: `${view.w} / ${view.h}` }} className={`block ${view ? '' : 'aspect-[9/16]'} w-full ${className}`} />;
}
