import { Maximize2, Minimize2, Pause, Play, RotateCcw, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { player } from '../services/playerService.js';
import { useEditorStore, useProject } from '../store/editorStore.js';
import { formatTime } from '../utils/formatUtils.js';
import { IconButton } from './ui.jsx';

/** Scrubber drawn as a ruler: one tick where each photo begins. Updated without React. */
function Scrubber({ timeline, dark }) {
  const input = useRef(null);
  const head = useRef(null);
  const fill = useRef(null);
  const clock = useRef(null);
  useEffect(
    () =>
      player.subscribe((time, duration) => {
        const at = duration ? (time / duration) * 100 : 0;
        head.current.style.left = `${at}%`;
        fill.current.style.width = `${at}%`;
        clock.current.textContent = formatTime(time);
        input.current.value = time;
        input.current.setAttribute('aria-valuetext', `${formatTime(time)} of ${formatTime(duration)}`);
      }),
    [timeline]
  );
  return (
    <div className="flex items-center gap-3 text-sm tabular-nums">
      <span ref={clock} className="w-9">
        0:00
      </span>
      <div className="relative h-9 flex-1 has-focus-visible:outline-2">
        <div className={`absolute inset-x-0 bottom-2 h-px ${dark ? 'bg-white/30' : 'bg-[#d4d4d4]'}`} />
        <div ref={fill} className={`absolute bottom-2 left-0 h-px ${dark ? 'bg-white' : 'bg-ink'}`} />
        {timeline.scenes.map((s) => (
          <span key={s.id} className={`absolute bottom-2 h-2.5 w-px ${dark ? 'bg-white/50' : 'bg-[#a8a8a8]'}`} style={{ left: `${(s.start / timeline.duration) * 100}%` }} />
        ))}
        <span ref={head} className="absolute bottom-1 h-6 w-[3px] -translate-x-1/2 bg-accent" />
        <input
          ref={input}
          type="range"
          min={0}
          max={timeline.duration}
          step={0.05}
          defaultValue={0}
          aria-label="Position in video"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          onChange={(e) => player.seek(Number(e.target.value))}
        />
      </div>
      <span className={`w-9 text-right ${dark ? 'text-white/60' : 'text-muted'}`}>{formatTime(timeline.duration)}</span>
    </div>
  );
}

export default function PlaybackControls({ compact = false, dark = false, full = false, onFull }) {
  const { timeline, photos } = useProject();
  const { playing, sceneIndex, monitorMuted } = useEditorStore((s) => s.playback);
  const setPlayback = useEditorStore((s) => s.setPlayback);
  const scene = timeline.scenes[sceneIndex];
  const where = scene?.type === 'photo' ? `Photo ${scene.photoIndex + 1} of ${photos.length}` : scene?.type === 'closing' ? 'Closing' : 'Opening';
  const tint = dark ? 'hover:bg-white/15' : '';
  return (
    <div className="w-full">
      <Scrubber timeline={timeline} dark={dark} />
      <div className="flex items-center justify-between">
        <span className={`w-28 text-sm tabular-nums ${dark ? 'text-white/70' : 'text-muted'} ${compact ? 'max-lg:hidden' : ''}`}>{where}</span>
        <div className="flex items-center">
          <IconButton label="Restart" className={`${tint} ${compact ? 'max-lg:hidden' : ''}`} onClick={() => player.seek(0)}>
            <RotateCcw size={18} strokeWidth={1.5} />
          </IconButton>
          <IconButton label="Previous photo" className={tint} disabled={sceneIndex === 0} onClick={() => player.seekScene(sceneIndex - 1)}>
            <SkipBack size={19} strokeWidth={1.5} />
          </IconButton>
          <IconButton label={playing ? 'Pause' : 'Play'} className={`mx-1 ${dark ? 'bg-white text-ink hover:bg-white/85' : 'bg-ink text-white hover:bg-black'}`} onClick={() => player.toggle()}>
            {playing ? <Pause size={19} fill="currentColor" strokeWidth={0} /> : <Play size={19} fill="currentColor" strokeWidth={0} className="ml-0.5" />}
          </IconButton>
          <IconButton label="Next photo" className={tint} disabled={sceneIndex >= timeline.scenes.length - 1} onClick={() => player.seekScene(sceneIndex + 1)}>
            <SkipForward size={19} strokeWidth={1.5} />
          </IconButton>
        </div>
        <div className={`flex justify-end ${compact ? '' : 'w-28'}`}>
          <IconButton label={monitorMuted ? 'Unmute preview' : 'Mute preview'} className={tint} onClick={() => setPlayback({ monitorMuted: !monitorMuted })}>
            {monitorMuted ? <VolumeX size={19} strokeWidth={1.5} /> : <Volume2 size={19} strokeWidth={1.5} />}
          </IconButton>
          <IconButton label={full ? 'Close full preview' : 'Full preview'} className={tint} onClick={onFull}>
            {full ? <Minimize2 size={18} strokeWidth={1.5} /> : <Maximize2 size={18} strokeWidth={1.5} />}
          </IconButton>
        </div>
      </div>
    </div>
  );
}
