import { useCallback } from 'react';
import { CancelledError, explain, exportVideo } from '../services/videoService.js';
import { player } from '../services/playerService.js';
import { getProject, useEditorStore } from '../store/editorStore.js';
import { navigate } from './useRoute.js';

let controller = null;

const warnBeforeLeaving = (e) => e.preventDefault();

/** Keeps the screen awake during long jobs, where the browser allows it. */
export async function holdAwake() {
  window.addEventListener('beforeunload', warnBeforeLeaving);
  let lock = null;
  try {
    lock = await navigator.wakeLock?.request('screen');
  } catch {
    // Not available; the job still runs.
  }
  return () => {
    window.removeEventListener('beforeunload', warnBeforeLeaving);
    lock?.release().catch(() => {});
  };
}

export function useVideoExporter() {
  const start = useCallback(async () => {
    if (controller) return;
    const { setExporting, resetExporting, setResult, audio } = useEditorStore.getState();
    controller = new AbortController();
    player.pause();
    resetExporting();
    setExporting({ status: 'working', stage: 'Checking photos' });
    const release = await holdAwake();
    let drawingSince = 0;
    let shown = 0;
    try {
      const forceFFmpeg = new URLSearchParams(window.location.search).get('encoder') === 'ffmpeg';
      const result = await exportVideo(getProject(), audio, {
        signal: controller.signal,
        forceFFmpeg,
        onProgress: (stage, progress) => {
          const now = performance.now();
          if (stage === 'Drawing frames') drawingSince ||= now;
          // A handful of UI updates a second is plenty.
          if (now - shown < 150 && useEditorStore.getState().exporting.stage === stage) return;
          shown = now;
          const share = (progress - 0.07) / 0.86;
          const spent = (now - drawingSince) / 1000;
          const eta = stage === 'Drawing frames' && spent > 3 && share > 0.02 ? (spent / share) * (1 - share) : null;
          setExporting({ stage, progress, eta });
        },
      });
      setResult(result);
      resetExporting();
      navigate('done');
    } catch (error) {
      if (error instanceof CancelledError || controller.signal.aborted) resetExporting();
      else {
        console.error(error);
        setExporting({ status: 'error', error: explain(error) });
      }
    } finally {
      controller = null;
      release();
    }
  }, []);
  const cancel = useCallback(() => controller?.abort(), []);
  return { start, cancel };
}
