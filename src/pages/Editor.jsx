import { useEffect, useRef, useState } from 'react';
import CustomizationPanel from '../components/CustomizationPanel.jsx';
import ExportPanel from '../components/ExportPanel.jsx';
import Header from '../components/Header.jsx';
import PhotoUploader from '../components/PhotoUploader.jsx';
import ProgressIndicator from '../components/ProgressIndicator.jsx';
import StepNav from '../components/StepNav.jsx';
import TemplateSelector from '../components/TemplateSelector.jsx';
import TimelineEditor from '../components/TimelineEditor.jsx';
import VideoPreview from '../components/VideoPreview.jsx';
import { Button, Confirm } from '../components/ui.jsx';
import { STEPS, navigate } from '../hooks/useRoute.js';
import { player } from '../services/playerService.js';
import { useEditorStore } from '../store/editorStore.js';

const PANELS = { timeline: TimelineEditor, template: TemplateSelector, customize: CustomizationPanel, export: ExportPanel };

export default function Editor({ step }) {
  const hasPhotos = useEditorStore((s) => s.photos.length > 0);
  const storageOk = useEditorStore((s) => s.storageOk);
  const clearProject = useEditorStore((s) => s.clearProject);
  const [confirming, setConfirming] = useState(false);
  const scroller = useRef(null);
  const Panel = PANELS[step];
  const next = STEPS[STEPS.findIndex((s) => s.id === step) + 1];
  const studio = step === 'export';

  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
    if (studio) player.seek(0);
  }, [step, studio]);

  return (
    <div className="flex h-dvh flex-col">
      <Header center={<ProgressIndicator step={step} />}>
        {hasPhotos && (
          <>
            <span className="mr-2 text-sm text-muted max-lg:hidden">{storageOk ? 'Saved in this browser' : 'Not saved in this browser'}</span>
            <Button look="quiet" className="max-sm:px-3 max-sm:text-sm" onClick={() => setConfirming(true)}>
              <span className="sm:hidden">Clear</span>
              <span className="max-sm:hidden">Clear project</span>
            </Button>
          </>
        )}
      </Header>

      {step === 'photos' || !Panel || !hasPhotos ? (
        <main ref={scroller} className="min-h-0 flex-1 overflow-y-auto">
          <PhotoUploader onContinue={() => navigate('create/timeline')} />
        </main>
      ) : (
        <main ref={scroller} className={`min-h-0 flex-1 max-lg:overflow-y-auto lg:grid ${studio ? 'lg:grid-cols-[minmax(0,1fr)_26rem]' : 'lg:grid-cols-[minmax(0,1fr)_min(30rem,38vw)]'}`}>
          {/* Phones: the preview stays pinned above the controls so every change is visible. */}
          <aside
            aria-label="Preview"
            className={`z-20 bg-white px-5 pb-1 max-lg:border-b max-lg:border-line lg:h-full lg:min-h-0 lg:bg-mist lg:px-8 lg:py-6 ${studio ? 'h-[min(72dvh,44rem)] pt-1 lg:order-first' : 'sticky top-0 h-[42dvh] pt-1 lg:static lg:order-last'}`}
          >
            <VideoPreview compact={!studio} />
          </aside>
          <div className="px-5 pt-6 pb-10 sm:px-8 lg:h-full lg:min-h-0 lg:overflow-y-auto lg:pt-8">
            <div className="mx-auto max-w-3xl">
              <Panel />
              {next && (
                <div className="mt-10 flex justify-end">
                  <Button onClick={() => navigate(`create/${next.id}`)}>Continue to {next.label.toLowerCase()}</Button>
                </div>
              )}
            </div>
          </div>
        </main>
      )}
      <StepNav step={step} locked={!hasPhotos} />
      <Confirm
        open={confirming}
        title="Clear this project?"
        body="Photos, captions, music and settings are removed from this browser. The originals on your device aren’t touched."
        action="Clear project"
        onConfirm={() => {
          player.pause();
          clearProject();
          navigate('create/photos');
        }}
        onClose={() => setConfirming(false)}
      />
    </div>
  );
}
