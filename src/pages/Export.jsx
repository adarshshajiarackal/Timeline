import { Download, Share2 } from 'lucide-react';
import { useMemo } from 'react';
import Header from '../components/Header.jsx';
import { Button } from '../components/ui.jsx';
import { navigate } from '../hooks/useRoute.js';
import { useEditorStore } from '../store/editorStore.js';
import { formatBytes, formatTime, slugify } from '../utils/formatUtils.js';

export default function Export() {
  const result = useEditorStore((s) => s.result);
  const title = useEditorStore((s) => s.settings.title);
  const clearProject = useEditorStore((s) => s.clearProject);
  const notify = useEditorStore((s) => s.notify);
  const format = result.format.toUpperCase();
  const filename = `${slugify(title)}.${result.format}`;
  const file = useMemo(() => new File([result.blob], filename, { type: result.blob.type }), [result.blob, filename]);
  const canShare = useMemo(() => {
    try {
      return Boolean(navigator.canShare?.({ files: [file] }));
    } catch {
      return false;
    }
  }, [file]);

  const share = async () => {
    try {
      await navigator.share({ files: [file], title: title || 'My TimeFrame video' });
    } catch (error) {
      if (error.name !== 'AbortError') notify('Sharing didn’t work on this device. Download the video and share it from your gallery.', 'error');
    }
  };

  const facts = [
    ['Length', formatTime(result.duration)],
    ['Dimensions', `${result.width} × ${result.height}`],
    ['File size', formatBytes(result.size)],
    ['Format', format],
  ];
  return (
    <div className="min-h-dvh">
      <Header>
        <Button look="quiet" onClick={() => navigate('create/export')}>
          Back to editor
        </Button>
      </Header>
      <main className="mx-auto grid max-w-5xl items-center gap-10 px-5 pt-4 pb-16 sm:px-8 lg:min-h-[calc(100dvh-4rem)] lg:grid-cols-[1fr_1.1fr] lg:gap-20 lg:pb-8">
        <video
          key={result.url}
          src={result.url}
          controls
          playsInline
          loop
          className="mx-auto aspect-[9/16] max-h-[62dvh] bg-mist shadow-[0_30px_60px_-35px_rgba(0,0,0,.45)] lg:max-h-[80dvh]"
        />
        <div className="max-lg:text-center">
          <h1 className="display text-5xl sm:text-6xl lg:text-7xl">Your memories are ready.</h1>
          <dl className="mt-9 grid grid-cols-2 gap-x-8 gap-y-5 text-left sm:max-w-sm max-lg:mx-auto">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt className="text-sm text-muted">{k}</dt>
                <dd className="mt-0.5 text-lg tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {result.note && <p className="mt-6 border-l-2 border-accent pl-3 text-left text-sm">{result.note}</p>}
          <div className="mt-9 flex flex-wrap gap-3 max-lg:justify-center">
            <a
              href={result.url}
              download={filename}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-ink px-6 font-[450] text-white hover:bg-black"
            >
              <Download size={18} strokeWidth={1.6} /> Download {format}
            </a>
            <Button
              look="outline"
              className="min-h-12"
              onClick={canShare ? share : () => notify('This browser can’t share files directly. Download the video, then send it from your device.')}
            >
              <Share2 size={18} strokeWidth={1.6} /> Share
            </Button>
          </div>
          <div className="mt-9 border-t border-line pt-6 text-left">
            <h2 className="font-[480]">Posting to Instagram</h2>
            <p className="mt-2 max-w-md text-[15px] text-muted">
              {canShare ? 'Tap Share and pick Instagram, or download the video and choose it in a new Reel or Story.' : 'Download the video, move it to your phone if needed, then choose it in a new Reel or Story.'} You add the
              caption and post it yourself inside Instagram.
            </p>
          </div>
          <button
            type="button"
            className="mt-7 min-h-11 underline decoration-line underline-offset-4 hover:decoration-ink"
            onClick={() => {
              clearProject();
              navigate('create/photos');
            }}
          >
            Create another video
          </button>
        </div>
      </main>
    </div>
  );
}
