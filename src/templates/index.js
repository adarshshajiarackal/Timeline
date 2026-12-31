import Polaroid, { polaroid } from './Polaroid.jsx';
import Cinematic, { cinematic } from './Cinematic.jsx';
import Scrapbook, { scrapbook } from './Scrapbook.jsx';
import Minimal, { minimal } from './Minimal.jsx';

/** To add a template: write one file with a draw() function and list it here. */
export const TEMPLATES = [
  { ...polaroid, Component: Polaroid },
  { ...cinematic, Component: Cinematic },
  { ...scrapbook, Component: Scrapbook },
  { ...minimal, Component: Minimal },
];

export const getTemplate = (id) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
