import { MotionConfig, motion } from 'framer-motion';
import { useEffect } from 'react';
import Notices from './components/Notices.jsx';
import { STEPS, navigate, useRoute } from './hooks/useRoute.js';
import Editor from './pages/Editor.jsx';
import Export from './pages/Export.jsx';
import Home from './pages/Home.jsx';
import { useEditorStore } from './store/editorStore.js';

export default function App() {
  const [section, step = 'photos'] = useRoute().split('/');
  const hydrated = useEditorStore((s) => s.hydrated);
  const hasPhotos = useEditorStore((s) => s.photos.length > 0);
  const hasResult = useEditorStore((s) => Boolean(s.result));

  // Steps that need photos (or a finished video) send people to where they can get them.
  useEffect(() => {
    if (!hydrated) return;
    if (section === 'create' && (!STEPS.some((s) => s.id === step) || (step !== 'photos' && !hasPhotos))) navigate('create/photos', { replace: true });
    if (section === 'done' && !hasResult) navigate(hasPhotos ? 'create/export' : 'create/photos', { replace: true });
  }, [section, step, hydrated, hasPhotos, hasResult]);
  useEffect(() => {
    window.scrollTo(0, 0); // braces matter: some browsers return a promise here
  }, [section]);

  const page = section === 'create' ? 'create' : section === 'done' ? 'done' : 'home';
  return (
    <MotionConfig reducedMotion="user">
      <motion.div key={page} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
        {page === 'home' && <Home />}
        {page === 'create' && hydrated && <Editor step={step} />}
        {page === 'done' && hasResult && <Export />}
      </motion.div>
      <Notices />
    </MotionConfig>
  );
}
