import { Music, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { readAudioFile } from '../services/audioService.js';
import { player } from '../services/playerService.js';
import { useEditorStore } from '../store/editorStore.js';
import { formatTime } from '../utils/formatUtils.js';
import { Button, IconButton, Slider, Toggle } from './ui.jsx';

const seconds = (v) => (v ? `${v}s` : 'Off');

export default function AudioUploader() {
  const audio = useEditorStore((s) => s.audio);
  const { setAudioFile, updateAudio, removeAudio, notify } = useEditorStore.getState();
  const input = useRef(null);
  const track = useRef(null);
  const [listening, setListening] = useState(false);

  useEffect(() => {
    if (track.current) track.current.volume = audio.volume;
  }, [audio.volume, audio.url]);

  const choose = async (file) => {
    if (!file) return;
    try {
      setAudioFile(await readAudioFile(file));
    } catch (error) {
      notify(error.message, 'error');
    }
  };

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac"
        hidden
        data-testid="audio-input"
        onChange={(e) => {
          choose(e.target.files[0]);
          e.target.value = '';
        }}
      />
      {!audio.url ? (
        <>
          <Button look="outline" onClick={() => input.current.click()}>
            <Music size={17} strokeWidth={1.5} /> Add music
          </Button>
          <p className="mt-3 text-sm text-muted">Use a track you own or have permission to share. It loops if it’s shorter than the video.</p>
        </>
      ) : (
        <div className="grid gap-5">
          <div className="flex items-center gap-3">
            <audio ref={track} src={audio.url} onPlay={() => setListening(true)} onPause={() => setListening(false)} onEnded={() => setListening(false)} />
            <IconButton
              label={listening ? 'Pause music' : 'Play music'}
              className="border border-line"
              onClick={() => {
                player.pause();
                listening ? track.current.pause() : track.current.play();
              }}
            >
              {listening ? <Pause size={17} /> : <Play size={17} className="ml-0.5" />}
            </IconButton>
            <div className="min-w-0 flex-1">
              <p className="truncate">{audio.name}</p>
              {audio.length > 0 && <p className="text-sm text-muted tabular-nums">{formatTime(audio.length)}</p>}
            </div>
          </div>
          <Slider label="Volume" min={0} max={1} step={0.05} value={audio.volume} format={(v) => `${Math.round(v * 100)}%`} onChange={(volume) => updateAudio({ volume })} />
          <Slider label="Fade in" min={0} max={5} step={0.5} value={audio.fadeIn} format={seconds} onChange={(fadeIn) => updateAudio({ fadeIn })} />
          <Slider label="Fade out" min={0} max={5} step={0.5} value={audio.fadeOut} format={seconds} onChange={(fadeOut) => updateAudio({ fadeOut })} />
          <Toggle label="Leave music out of the video" checked={audio.muted} onChange={(muted) => updateAudio({ muted })} />
          <div className="flex gap-2">
            <Button look="outline" onClick={() => input.current.click()}>
              Change track
            </Button>
            <Button look="quiet" onClick={removeAudio}>
              Remove
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
