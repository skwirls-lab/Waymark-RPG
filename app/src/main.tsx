import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
// The typefaces are bundled with the app, so the first screen needs no other
// site and the app looks right offline.
import '@fontsource/atkinson-hyperlegible/latin-400.css';
import '@fontsource/atkinson-hyperlegible/latin-700.css';
import '@fontsource/atkinson-hyperlegible/latin-400-italic.css';
import '@fontsource-variable/fraunces/opsz.css';
import '../../site/src/tokens.css';
import './app.css';
import { App } from './App';
import { AuthProvider } from './auth';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { UpdateBar, offerUpdate } from './ui/UpdateBar';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ErrorBoundary>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ErrorBoundary>
      <UpdateBar />
    </BrowserRouter>
  </StrictMode>,
);

// The offline cache downloads the whole app. Start it only after the first
// screen has loaded, so it never competes with what the person is waiting for.
window.addEventListener('load', () => {
  setTimeout(() => {
    void import('virtual:pwa-register').then(({ registerSW }) => {
      const update = registerSW({
        immediate: true,
        onNeedRefresh: () => offerUpdate(() => void update(true)),
      });
    });
  }, 3000);
});
