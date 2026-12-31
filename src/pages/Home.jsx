import { useEffect, useMemo, useState } from 'react';
import Header, { Wordmark } from '../components/Header.jsx';
import { Button } from '../components/ui.jsx';
import { navigate } from '../hooks/useRoute.js';
import { loadSamples, sampleImages, sampleProject } from '../services/sampleService.js';
import { useEditorStore } from '../store/editorStore.js';
import { TEMPLATES } from '../templates/index.js';
import { loadFonts } from '../utils/drawing.js';

const HERO = { backgroundColor: '#FFFFFF' };
// Wider than the video so prints slide in from the edge of the page.
const HERO_VIEW = { x: -810, y: 225, w: 2700, h: 1545 };
const TITLED = { title: 'Our year, 2026', openingMessage: 'Six days worth keeping' };

const HOW = [
  ['Add photos', 'Pick up to 50 from your phone or computer. Dates are read from each photo, so they can line up oldest to newest.'],
  ['Shape the timeline', 'Drag photos into place, write captions, and choose how long each one stays.'],
  ['Choose a template', 'See your own photos in all four styles, then adjust the type, colors and music.'],
  ['Save the video', 'Export a vertical MP4 that’s ready for Reels, Stories or the family group chat.'],
];
const FEATURES = [
  ['Private by design', 'Photos are read, edited and turned into video on your own device. There’s no server to send them to.'],
  ['No account', 'Open the page and start. Your project is kept in this browser until you clear it.'],
  ['What you see is what you get', 'The preview and the finished file are drawn by the same code, frame for frame.'],
  ['Your own soundtrack', 'Add a track you own, set the volume, and let it fade in and out.'],
];

export default function Home() {
  const [ready, setReady] = useState(false);
  const setTemplate = useEditorStore((s) => s.setTemplate);
  const resuming = useEditorStore((s) => s.photos.length > 0);
  useEffect(() => {
    let on = true;
    Promise.all([loadSamples(), loadFonts()]).then(() => on && setReady(true), () => {});
    return () => (on = false);
  }, []);
  const [Hero] = TEMPLATES;
  const hero = useMemo(() => ready && sampleProject(Hero, HERO), [ready, Hero]);
  const reels = useMemo(() => ready && TEMPLATES.map((t) => sampleProject(t, TITLED)), [ready]);

  const start = () => navigate('create/photos');
  return (
    <>
      <Header>
        <Button look="quiet" onClick={start}>
          {resuming ? 'Continue project' : 'Create'}
        </Button>
      </Header>
      <main>
        <section className="flex flex-col items-center overflow-hidden px-5 pt-[clamp(1.5rem,5vh,4rem)] text-center">
          <h1 className="display text-[clamp(3rem,8.4vw,6.75rem)]">Your memories, in motion.</h1>
          <p className="mt-5 max-w-xl text-lg text-balance text-muted">Turn your favourite photographs into a beautiful timeline video.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button className="min-h-12 px-7" onClick={start}>
              Create Your Video
            </Button>
            <Button look="outline" className="min-h-12 px-7" onClick={() => document.getElementById('templates').scrollIntoView({ behavior: 'smooth' })}>
              Explore Templates
            </Button>
          </div>
          {/* The Polaroid template itself, on white. */}
          <div className="mt-5 flex w-screen justify-center overflow-hidden">
            <div className="aspect-[2700/1545] w-[min(62rem,235vw)] shrink-0">
              {hero && <Hero.Component project={hero} images={sampleImages} playing time={5.6} resolution={1600} view={HERO_VIEW} label="Sample photos landing on a pile, one after another" />}
            </div>
          </div>
        </section>

        <section id="templates" className="mt-24 scroll-mt-6 bg-mist py-20 sm:py-28">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <h2 className="display text-4xl sm:text-6xl">Four ways to tell it</h2>
            <p className="mt-4 max-w-xl text-muted">Same photos, same order, a different mood. You can switch at any time.</p>
          </div>
          <div className="no-scrollbar mx-auto mt-12 flex max-w-6xl snap-x scroll-px-5 gap-5 overflow-x-auto px-5 pb-6 sm:px-8 lg:grid lg:grid-cols-4 lg:gap-7 lg:overflow-visible">
            {TEMPLATES.map((t, i) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTemplate(t.id);
                  start();
                }}
                className="group w-60 shrink-0 snap-start self-start text-left lg:w-auto"
              >
                <span className="block aspect-[9/16] bg-white shadow-[0_24px_40px_-28px_rgba(0,0,0,.45)]">
                  {reels && <t.Component project={reels[i]} images={sampleImages} playing time={i * 1.7 + 3} label="" />}
                </span>
                <span className="mt-5 block text-xl font-[400] tracking-tight underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-ink">{t.name}</span>
                <span className="mt-1.5 block text-[15px] leading-snug text-[#6a6a6a]">{t.description}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-28">
          <h2 className="display text-4xl sm:text-6xl">How it works</h2>
          <ol className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
            {HOW.map(([title, body], i) => (
              <li key={title} className="lg:pr-8">
                <div aria-hidden="true" className="mb-6 flex h-9 items-end gap-[11px] overflow-hidden">
                  <span className="h-9 w-[2px] shrink-0 bg-accent" />
                  {Array.from({ length: 22 }, (_, n) => (
                    <span key={n} className="h-3.5 w-px shrink-0 bg-[#c9c9c9]" />
                  ))}
                </div>
                <h3 className="text-xl font-[420] tracking-tight">
                  {i + 1}. {title}
                </h3>
                <p className="mt-2 text-muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-24 sm:px-8 lg:grid-cols-[1fr_1.6fr] lg:pb-32">
          <h2 className="display text-4xl sm:text-6xl">Nothing leaves your device</h2>
          <dl className="border-t border-line">
            {FEATURES.map(([title, body]) => (
              <div key={title} className="grid gap-1 border-b border-line py-6 sm:grid-cols-[1fr_1.7fr] sm:gap-8">
                <dt className="text-lg tracking-tight">{title}</dt>
                <dd className="text-muted">{body}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <footer className="border-t border-line px-5 py-12 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6">
          <Wordmark />
          <p className="text-sm text-muted">Free to use, with no sign-up. Runs entirely in your browser.</p>
          <Button onClick={start}>Create Your Video</Button>
        </div>
      </footer>
    </>
  );
}
