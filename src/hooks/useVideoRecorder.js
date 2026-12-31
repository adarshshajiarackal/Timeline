import { useCallback, useEffect, useRef } from 'react';
import { player } from '../services/playerService.js';
import { imageCache } from '../services/imageService.js';
import { explain, finishRecording, pickRecordingType } from '../services/videoService.js';
import { getProject, useEditorStore } from '../store/editorStore.js';
import { FPS, photoIdsNear } from '../utils/animationEngine.js';
import { loadFonts } from '../utils/drawing.js';
import { navigate } from './useRoute.js';
import { holdAwake } from './useVideoExporter.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const canRecord = () => typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

/** Real-time recording: countdown, play from the start, capture canvas + music, make an MP4. */
export function useVideoRecorder() {
  const session = useRef(null);
  const canvas = useRef(null);
  const store = useEditorStore.getState;

  const end = useCallback(() => {
    const s = session.current;
    session.current = null;
    if (!s) return;
    s.abort.abort();
    s.unsubscribe?.();
    s.release?.();
    s.tracks?.forEach((t) => t.stop());
    player.onEnd = null;
    player.pause();
  }, []);

  const cancel = useCallback(() => {
    const recorder = session.current?.recorder;
    end();
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    store().resetRecording();
  }, [end, store]);

  const stop = useCallback(() => {
    const recorder = session.current?.recorder;
    if (recorder && recorder.state !== 'inactive') {
      player.pause();
      recorder.stop();
    }
  }, []);

  const pause = useCallback(() => {
    const recorder = session.current?.recorder;
    if (recorder?.state !== 'recording') return;
    recorder.pause();
    player.pause();
    store().setRecording({ status: 'paused' });
  }, [store]);

  const resume = useCallback(() => {
    const recorder = session.current?.recorder;
    if (recorder?.state !== 'paused') return;
    recorder.resume();
    player.play();
    store().setRecording({ status: 'recording' });
  }, [store]);

  const start = useCallback(async () => {
    if (session.current) return;
    const { setRecording, resetRecording, setResult, audio, photos } = store();
    const s = { abort: new AbortController() };
    session.current = s;
    const stale = () => session.current !== s;
    resetRecording();
    player.pause();
    player.seek(0);
    const withMusic = Boolean(audio.url) && !audio.muted;
    if (withMusic) player.music.setup(); // unlock sound while we're still inside the click
    setRecording({ status: 'countdown', countdown: 3 });
    try {
      s.release = await holdAwake();
      await Promise.all([loadFonts(photos.map((p) => p.caption).join('')), imageCache.ensure(photoIdsNear(getProject(), 0, 2))]);
      for (let n = 3; n > 0; n--) {
        if (stale()) return s.release();
        setRecording({ countdown: n });
        await wait(1000);
      }
      if (stale()) return s.release();
      if (!canvas.current) throw new Error('The recording screen didn’t open. Try again.');

      const stream = canvas.current.captureStream(FPS);
      if (withMusic) player.music.stream().getAudioTracks().forEach((t) => stream.addTrack(t.clone()));
      s.tracks = stream.getTracks();
      const mimeType = pickRecordingType(withMusic);
      const recorder = new MediaRecorder(stream, { ...(mimeType && { mimeType }), videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 });
      s.recorder = recorder;
      const parts = [];
      recorder.ondataavailable = (e) => e.data.size && parts.push(e.data);
      recorder.onerror = () => {
        end();
        setRecording({ status: 'error', error: 'The browser stopped the recording. Try Export MP4 instead.' });
      };
      recorder.onstop = async () => {
        if (stale()) return; // cancelled
        const seconds = player.time;
        s.unsubscribe?.();
        player.onEnd = null;
        s.tracks.forEach((t) => t.stop());
        setRecording({ status: 'processing', progress: 0 });
        try {
          const recording = new Blob(parts, { type: recorder.mimeType || mimeType || 'video/webm' });
          if (recording.size < 1000) throw new Error('Nothing was recorded. Try again, or use Export MP4.');
          const result = await finishRecording(recording, seconds, { signal: s.abort.signal, onProgress: (progress) => setRecording({ progress }) });
          if (stale()) return;
          setResult(result);
          end();
          resetRecording();
          navigate('done');
        } catch (error) {
          if (stale()) return;
          end();
          setRecording({ status: 'error', error: explain(error) });
        }
      };

      let shown = -1;
      s.unsubscribe = player.subscribe((time) => {
        const tenth = Math.floor(time * 4);
        if (tenth === shown) return;
        shown = tenth;
        setRecording({ elapsed: time });
      });
      player.onEnd = () => setTimeout(stop, 200); // let the last frame be captured
      recorder.start(1000);
      setRecording({ status: 'recording' });
      player.seek(0);
      player.play();
    } catch (error) {
      if (stale()) return;
      end();
      setRecording({ status: 'error', error: explain(error) });
    }
  }, [store, end, stop]);

  // Browsers freeze animation in hidden tabs, so pause instead of recording a still.
  useEffect(() => {
    const onHide = () => document.hidden && pause();
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      if (session.current) cancel();
    };
  }, [pause, cancel]);

  return { start, stop, pause, resume, cancel, canvas };
}
