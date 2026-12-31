import { useSyncExternalStore } from 'react';

/** Tiny hash router: every page works on any static host without rewrite rules. */
const read = () => window.location.hash.replace(/^#\/?/, '');
const subscribe = (fn) => {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
};
export const useRoute = () => useSyncExternalStore(subscribe, read);
export const navigate = (path, { replace = false } = {}) => {
  if (replace) {
    history.replaceState(null, '', `#/${path}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else window.location.hash = `/${path}`;
};

export const STEPS = [
  { id: 'photos', label: 'Photos' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'template', label: 'Template' },
  { id: 'customize', label: 'Customize' },
  { id: 'export', label: 'Preview' },
];
