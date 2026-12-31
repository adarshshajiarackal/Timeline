import { useVideoExporter } from '../hooks/useVideoExporter.js';
import { useEditorStore, useProject } from '../store/editorStore.js';
import { formatTime, plural } from '../utils/formatUtils.js';
import RecordingControls from './RecordingControls.jsx';
import { Button, Dialog } from './ui.jsx';

function remaining(eta) {
  if (eta == null) return 'Working out how long this will take';
  if (eta < 60) return `About ${Math.max(5, Math.ceil(eta / 5) * 5)} seconds left`;
  return `About ${plural(Math.ceil(eta / 60), 'minute')} left`;
}

function ExportProgress({ onCancel, onRetry }) {
  const { status, stage, progress, eta, error } = useEditorStore((s) => s.exporting);
  const reset = useEditorStore((s) => s.resetExporting);
  const percent = Math.floor(progress * 100);
  const ticks = 40;
  return (
    <Dialog open={status !== 'idle'} onClose={status === 'error' ? reset : undefined} label="Export" full>
      <div className="flex h-full flex-col items-center justify-center px-6 text-center">
        {status === 'error' ? (
          <div role="alert" className="max-w-md">
            <h2 className="display text-5xl">The export didn’t finish</h2>
            <p className="mt-6 text-muted">{error}</p>
            <div className="mt-9 flex justify-center gap-2">
              <Button look="outline" onClick={reset}>
                Back to preview
              </Button>
              <Button onClick={onRetry}>Try again</Button>
            </div>
          </div>
        ) : (
          <>
            <p className="display text-8xl tabular-nums sm:text-9xl">{percent}%</p>
            <div className="mt-10 flex h-10 items-end gap-[6px]" role="progressbar" aria-label="Export progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
              {Array.from({ length: ticks }, (_, i) => {
                const at = Math.min(ticks - 1, Math.floor(progress * ticks));
                return <span key={i} className={`w-[2px] ${i === at ? 'h-10 bg-accent' : i < at ? 'h-5 bg-ink' : 'h-5 bg-line'}`} />;
              })}
            </div>
            <p className="mt-8">{stage}</p>
            <p className="mt-1 text-sm text-muted">{stage === 'Drawing frames' ? remaining(eta) : stage === 'Loading video engine' ? '12 MB, only downloaded once' : '\u00a0'}</p>
            <Button look="outline" className="mt-10" onClick={onCancel}>
              Cancel export
            </Button>
          </>
        )}
      </div>
    </Dialog>
  );
}

export default function ExportPanel() {
  const { timeline, photos, template } = useProject();
  const audio = useEditorStore((s) => s.audio);
  const { start, cancel } = useVideoExporter();
  const heavy = photos.length > 25 || timeline.duration > 90;
  const facts = [
    ['Length', formatTime(timeline.duration)],
    ['Photos', photos.length],
    ['Template', template.name],
    ['Size', '1080 × 1920, 30 fps'],
    ['Music', audio.url ? (audio.muted ? 'Left out' : audio.name) : 'None'],
  ];
  return (
    <section>
      <h1 className="display text-4xl sm:text-5xl">Preview</h1>
      <dl className="mt-6 border-t border-line text-[15px]">
        {facts.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-6 border-b border-line py-2.5">
            <dt className="text-muted">{k}</dt>
            <dd className="truncate">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 grid gap-7">
        <div>
          <Button className="w-full" onClick={start} disabled={!photos.length}>
            Export MP4
          </Button>
          <p className="mt-3 text-sm text-muted">Best quality. Draws every frame one by one, so nothing is skipped on slower devices.</p>
          {heavy && (
            <p className="mt-3 border-l-2 border-accent pl-3 text-sm">This is a long project. It may take several minutes and a lot of memory, so close other tabs first.</p>
          )}
        </div>
        <RecordingControls disabled={!photos.length} />
      </div>
      <ExportProgress onCancel={cancel} onRetry={start} />
    </section>
  );
}
