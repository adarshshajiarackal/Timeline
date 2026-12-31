import { useEditorStore, useProject } from '../store/editorStore.js';
import { navigate } from '../hooks/useRoute.js';
import { FONTS } from '../utils/drawing.js';
import { MAX_PHOTO_DURATION, MIN_PHOTO_DURATION } from '../utils/timelineUtils.js';
import AudioUploader from './AudioUploader.jsx';
import { ClosingField, TitleFields } from './TimelineEditor.jsx';
import { Button, Choices, Slider, Toggle } from './ui.jsx';

const SWATCHES = ['#FFFFFF', '#EFEAE1', '#D8C3A1', '#DDE3DC', '#CBD5DE', '#E9D3CE', '#2F3B35', '#1E2A3A', '#0C0C0E'];
const FONT_OPTIONS = [
  { value: 'auto', label: 'Template default' },
  ...Object.entries(FONTS).map(([value, f]) => ({ value, label: f.label, style: { fontFamily: `"${f.family}"`, fontSize: value === 'handwritten' ? 19 : value === 'editorial' ? 17 : undefined } })),
];
const POSITIONS = [
  { value: 'auto', label: 'Template default' },
  { value: 'top', label: 'Top' },
  { value: 'center', label: 'Middle' },
  { value: 'bottom', label: 'Bottom' },
];
const seconds = (v) => `${v.toFixed(1)}s`;

function Group({ title, children }) {
  return (
    <section className="grid gap-6 border-t border-line py-8">
      <h2 className="text-xl font-[420] tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function BackgroundPicker({ value, fallback, onChange }) {
  const custom = value && !SWATCHES.includes(value);
  return (
    <fieldset>
      <legend className="mb-2 text-[15px]">Background color</legend>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={!value}
          onClick={() => onChange(null)}
          className={`min-h-10 rounded-full border px-4 text-sm ${value ? 'border-line hover:border-[#999]' : 'border-ink bg-ink text-white'}`}
        >
          Template default
        </button>
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Background ${c}`}
            aria-pressed={value === c}
            onClick={() => onChange(c)}
            className={`size-10 rounded-full border border-black/15 ${value === c ? 'outline-2 outline-offset-2 outline-ink' : ''}`}
            style={{ background: c }}
          />
        ))}
        <label className={`relative flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm has-focus-visible:outline-2 ${custom ? 'border-ink' : 'border-line hover:border-[#999]'}`}>
          <span className="size-4 rounded-full border border-black/15" style={{ background: value ?? fallback }} />
          Custom
          <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={value ?? fallback} onChange={(e) => onChange(e.target.value.toUpperCase())} />
        </label>
      </div>
    </fieldset>
  );
}

export default function CustomizationPanel() {
  const { photos, template, settings } = useProject();
  const update = useEditorStore((s) => s.updateSettings);
  const setAllDurations = useEditorStore((s) => s.setAllDurations);
  const durations = new Set(photos.map((p) => p.duration));
  const average = photos.reduce((n, p) => n + p.duration, 0) / (photos.length || 1);

  return (
    <div>
      <h1 className="display mb-7 text-4xl sm:text-5xl">Customize</h1>
      <Group title="Titles">
        <TitleFields />
        <ClosingField />
      </Group>
      <Group title="Look">
        <BackgroundPicker value={settings.backgroundColor} fallback={template.background} onChange={(backgroundColor) => update({ backgroundColor })} />
        <Choices label="Font style" value={settings.fontStyle} options={FONT_OPTIONS} onChange={(fontStyle) => update({ fontStyle })} />
        <Slider label="Font size" min={0.7} max={1.4} step={0.05} value={settings.fontSize} format={(v) => `${Math.round(v * 100)}%`} onChange={(fontSize) => update({ fontSize })} />
        <Choices label="Text position" value={settings.textPosition} options={POSITIONS} onChange={(textPosition) => update({ textPosition })} />
        {template.id === 'cinematic' && (
          <Choices
            label="Wide photos"
            value={settings.photoFit}
            options={[
              { value: 'fill', label: 'Fill the screen' },
              { value: 'fit', label: 'Show the whole photo' },
            ]}
            onChange={(photoFit) => update({ photoFit })}
          />
        )}
      </Group>
      <Group title="Photos">
        <div>
          <Toggle label="Show dates" checked={settings.showDates} onChange={(showDates) => update({ showDates })} />
          <Toggle label="Show captions" checked={settings.showCaptions} onChange={(showCaptions) => update({ showCaptions })} />
        </div>
        <Slider
          label="Time per photo"
          min={MIN_PHOTO_DURATION}
          max={MAX_PHOTO_DURATION}
          step={0.5}
          value={Math.round(average * 2) / 2}
          format={(v) => (durations.size > 1 ? 'Mixed' : seconds(v))}
          onChange={setAllDurations}
        />
        <Slider label="Transition time" min={0} max={2} step={0.1} value={settings.transition} format={seconds} onChange={(transition) => update({ transition })} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">Photo order and individual times are set in the timeline.</p>
          <Button look="outline" onClick={() => navigate('create/timeline')}>
            Reorder photos
          </Button>
        </div>
      </Group>
      <Group title="Music">
        <AudioUploader />
      </Group>
    </div>
  );
}
