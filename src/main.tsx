import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import ErrorBoundary from './components/ErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);

if (
  'serviceWorker' in navigator &&
  import.meta.env.PROD &&
  window.location.protocol.startsWith('http') &&
  window.location.hostname !== 'appassets.matchwallet.local'
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Ignore SW registration failure on restricted browsers
    });
  });
}
