import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Start fetching the 3D circuit chunk immediately on desktop/fast connections in parallel with core boot
if (typeof window !== 'undefined' && window.innerWidth >= 768) {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  const search = window.location.search;
  const hash = window.location.hash;
  if (
    !conn?.saveData &&
    conn?.effectiveType !== '2g' &&
    conn?.effectiveType !== 'slow-2g' &&
    !search.includes('view=2d') &&
    (!hash || hash === '#' || search.includes('view=3d'))
  ) {
    void import('./components/MedTechRoverWorld');
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
