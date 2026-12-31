import { AnimatePresence, motion } from 'framer-motion';
import { Pause, Play, Square } from 'lucide-react';
import { canRecord, useVideoRecorder } from '../hooks/useVideoRecorder.js';
import { useEditorStore, useProject } from '../store/editorStore.js';
import { formatTime } from '../utils/formatUtils.js';
import { VideoSurface } from './VideoPreview.jsx';
import { Button, Dialog } from './ui.jsx';

export default function RecordingControls({ disabled }) {
  const recording = useEditorStore((s) => s.recording);
  const resetRecording = useEditorStore((s) => s.resetRecording);
  const { timeline } = useProject();
  const { start, stop, pause, resume, cancel, canvas } = useVideoRecorder();
  const supported = canRecord();
  const { status } = recording;
  const live = status === 'recording' || status === 'paused';

  return (
    <div>
      <Button look="record" className="w-full" disabled={disabled || !supported} onClick={start}>
        <span aria-hidden="true" className="size-3 rounded-full bg-accent" />
        Record
      </Button>
      <p className="mt-3 text-sm text-muted">
        {supported ? 'Plays the slideshow once and films it live. Keep this tab open until it finishes.' : 'This browser can’t record. Use Export MP4 instead.'}
      </p>

      <Dialog open={status !== 'idle'} onClose={status === 'error' ? resetRecording : cancel} label="Recording" full dark>
        <div className="flex h-full flex-col items-center gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex h-8 shrink-0 items-center gap-3 tabular-nums" role="status">
            {status === 'countdown' && 'Get ready'}
            {live && (
              <>
                <span aria-hidden="true" className={`size-3 rounded-full bg-accent ${status === 'recording' ? 'animate-pulse' : 'opacity-40'}`} />
                <span>{status === 'paused' ? 'Paused' : 'Recording'}</span>
                <span className="text-white/60">
                  {formatTime(recording.elapsed)} / {formatTime(timeline.duration)}
                </span>
              </>
            )}
            {status === 'processing' && 'Recording complete'}
          </div>
          <div className="relative flex min-h-0 w-full flex-1 items-center justify-center">
            <VideoSurface className="h-full" interactive={false} onReady={(node) => (canvas.current = node)} />
            {!live && (
              <div className="absolute inset-0 grid place-items-center bg-[#0c0c0e]/70 px-6 text-center">
                {status === 'countdown' && (
                  <AnimatePresence mode="popLayout">
                    <motion.span key={recording.countdown} className="text-[11rem] leading-none font-extralight" initial={{ opacity: 0, scale: 1.25 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
                      {recording.countdown}
                    </motion.span>
                  </AnimatePresence>
                )}
                {status === 'processing' && (
                  <div>
                    <p className="text-7xl font-extralight tabular-nums">{Math.round(recording.progress * 100)}%</p>
                    <p className="mt-4 text-white/70">Preparing your MP4</p>
                  </div>
                )}
                {status === 'error' && (
                  <div role="alert" className="max-w-sm">
                    <p className="text-3xl font-light">The recording didn’t finish</p>
                    <p className="mt-4 text-white/70">{recording.error}</p>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="flex shrink-0 items-center justify-center gap-2">
            {live && (
              <>
                <Button look="quiet" className="hover:bg-white/15" onClick={status === 'paused' ? resume : pause}>
                  {status === 'paused' ? <Play size={17} /> : <Pause size={17} />}
                  {status === 'paused' ? 'Resume' : 'Pause'}
                </Button>
                <Button look="outline" className="border-white text-ink" onClick={stop}>
                  <Square size={13} fill="#E34B36" stroke="none" />
                  Stop
                </Button>
              </>
            )}
            {status === 'error' ? (
              <Button look="outline" className="text-ink" onClick={resetRecording}>
                Close
              </Button>
            ) : (
              <Button look="quiet" className="hover:bg-white/15" onClick={cancel}>
                Cancel
              </Button>
            )}
          </div>
        </div>
      </Dialog>
    </div>
  );
}
