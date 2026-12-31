import { useEffect, useRef, useState } from 'react';
import { player } from '../services/playerService.js';
import PlaybackControls from './PlaybackControls.jsx';
import { Dialog } from './ui.jsx';

/** The 1080 × 1920 canvas itself, scaled to fit. Drawn by the same code as the export. */
export function VideoSurface({ className = '', onReady, interactive = true }) {
  const ref = useRef(null);
  useEffect(() => {
    const detach = player.attach(ref.current);
    onReady?.(ref.current);
    return detach;
  }, []);
  return (
    <canvas
      ref={ref}
      data-testid="video-surface"
      role="img"
      aria-label="Video preview"
      onClick={interactive ? () => player.toggle() : undefined}
      className={`block aspect-[9/16] max-h-full min-h-0 max-w-full bg-mist ${interactive ? 'cursor-pointer' : ''} ${className}`}
    />
  );
}

export default function VideoPreview({ compact = false }) {
  const [full, setFull] = useState(false);
  useEffect(() => () => player.pause(), []);

  // Space plays and pauses, unless a control is focused.
  useEffect(() => {
    const onKey = (e) => {
      if (e.code !== 'Space' || e.target.closest?.('input,textarea,button,a,[role=button]')) return;
      e.preventDefault();
      player.toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col items-center gap-2">
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        <VideoSurface className="h-full shadow-[0_0_0_1px_#e5e5e5,0_24px_50px_-30px_rgba(0,0,0,.35)]" />
      </div>
      <div className="w-full max-w-md shrink-0">
        <PlaybackControls compact={compact} onFull={() => setFull(true)} />
      </div>
      <Dialog open={full} onClose={() => setFull(false)} label="Full preview" full dark>
        <div className="flex h-full flex-col items-center gap-2 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
          <div className="flex min-h-0 w-full flex-1 items-center justify-center">
            <VideoSurface className="h-full" />
          </div>
          <div className="w-full max-w-lg shrink-0">
            <PlaybackControls dark full onFull={() => setFull(false)} />
          </div>
        </div>
      </Dialog>
    </div>
  );
}
