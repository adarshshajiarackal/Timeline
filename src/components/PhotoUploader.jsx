import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { usePhotoUpload } from '../hooks/usePhotoUpload.js';
import { ACCEPT, LIMITS } from '../services/imageService.js';
import { useEditorStore } from '../store/editorStore.js';
import { formatBytes, plural } from '../utils/formatUtils.js';
import PhotoGrid from './PhotoGrid.jsx';
import { Button, Choices, Confirm } from './ui.jsx';

const SORTS = [
  { value: 'upload', label: 'Upload order' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'newest', label: 'Newest first' },
  { value: 'manual', label: 'My own order' },
];

/** Hidden file input plus the button that opens it. Reused by the timeline. */
export function AddPhotosButton({ onFiles, children, ...props }) {
  const input = useRef(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        data-testid="photo-input"
        onChange={(e) => {
          onFiles([...e.target.files]);
          e.target.value = '';
        }}
      />
      <Button {...props} onClick={() => input.current.click()}>
        {children}
      </Button>
    </>
  );
}

export default function PhotoUploader({ onContinue }) {
  const photos = useEditorStore((s) => s.photos);
  const sortMode = useEditorStore((s) => s.sortMode);
  const setSortMode = useEditorStore((s) => s.setSortMode);
  const clearPhotos = useEditorStore((s) => s.clearPhotos);
  const { addFiles, addSamples, pending, busy } = usePhotoUpload();
  const [dragging, setDragging] = useState(false);
  const [confirming, setConfirming] = useState(false);

  // Files can be dropped anywhere on the page.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes('Files');
    const on = {
      dragenter: (e) => hasFiles(e) && (depth++, setDragging(true)),
      dragleave: (e) => hasFiles(e) && --depth <= 0 && setDragging(false),
      dragover: (e) => hasFiles(e) && e.preventDefault(),
      drop: (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth = 0;
        setDragging(false);
        addFiles([...e.dataTransfer.files]);
      },
    };
    Object.entries(on).forEach(([k, fn]) => window.addEventListener(k, fn));
    return () => Object.entries(on).forEach(([k, fn]) => window.removeEventListener(k, fn));
  }, [addFiles]);

  const undated = photos.filter((p) => !p.date).length;
  const empty = !photos.length && !busy;

  return (
    <div className={`mx-auto flex min-h-full max-w-5xl flex-col px-5 pt-8 pb-10 sm:px-8 ${empty ? 'justify-center' : ''}`}>
      {empty ? (
        <div className={`flex flex-col items-center text-center transition-opacity ${dragging ? 'opacity-40' : ''}`}>
          <div aria-hidden="true" className="relative mb-12 h-52 w-44">
            {[-9, 6, -2].map((r, i) => (
              <div key={r} className="absolute inset-0 border border-line bg-white p-2.5 shadow-[0_10px_30px_-12px_rgba(0,0,0,.25)]" style={{ rotate: `${r}deg` }}>
                <div className="grid h-[82%] place-items-center bg-mist">{i === 2 && <Plus size={28} strokeWidth={1.1} />}</div>
              </div>
            ))}
          </div>
          <h1 className="display text-5xl sm:text-6xl">Add your photos</h1>
          <p className="mt-5 max-w-md text-muted">
            Drop them anywhere on this page, or choose them from your device. They stay in this browser and are never uploaded.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <AddPhotosButton onFiles={addFiles}>Choose photos</AddPhotosButton>
            <Button look="outline" onClick={addSamples}>
              Try sample photos
            </Button>
          </div>
          <p className="mt-8 text-sm text-muted">
            JPG, PNG, WebP or HEIC. Up to {LIMITS.photos} photos, {formatBytes(LIMITS.fileSize)} each.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <div>
              <h1 className="display text-4xl sm:text-5xl">{plural(photos.length, 'photo')}</h1>
              <p className="mt-2 text-sm text-muted" role="status">
                {busy
                  ? `Reading ${plural(pending, 'more photo')}…`
                  : `${LIMITS.photos - photos.length} more can be added. ${formatBytes(photos.reduce((n, p) => n + p.size, 0))} in total.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button look="quiet" onClick={() => setConfirming(true)} disabled={busy}>
                Clear all
              </Button>
              <AddPhotosButton look="outline" onFiles={addFiles}>
                Add photos
              </AddPhotosButton>
              <Button onClick={onContinue} disabled={busy || !photos.length}>
                Continue
              </Button>
            </div>
          </div>
          <div className="mt-7">
            <Choices label="Order" hideLabel value={sortMode} options={SORTS} onChange={setSortMode} />
            {['oldest', 'newest'].includes(sortMode) && undated > 0 && (
              <p className="mt-3 text-sm text-muted">
                {plural(undated, 'photo')} had no date, so {undated === 1 ? 'it is' : 'they are'} at the end. You can set dates in the next step.
              </p>
            )}
          </div>
          <PhotoGrid pending={pending} />
        </>
      )}
      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-30 grid place-items-center border border-ink bg-white/90">
          <p className="display text-5xl">Drop to add</p>
        </div>
      )}
      <Confirm
        open={confirming}
        title="Remove every photo?"
        body="Captions and dates go too. The originals on your device aren’t touched."
        action="Remove all"
        onConfirm={clearPhotos}
        onClose={() => setConfirming(false)}
      />
    </div>
  );
}
