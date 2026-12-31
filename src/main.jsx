import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter';
import '@fontsource/caveat/500.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/courier-prime/400.css';
import './styles/index.css';
import App from './App.jsx';
import { startPersistence } from './services/storageService.js';
import { player } from './services/playerService.js';
import { useEditorStore } from './store/editorStore.js';
import { loadFonts } from './utils/drawing.js';

startPersistence(useEditorStore);
loadFonts().then(() => player.requestDraw());

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
