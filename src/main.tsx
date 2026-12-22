import '@fontsource-variable/big-shoulders-display/wght';
import '@fontsource-variable/heebo/wght';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '@fontsource/ibm-plex-sans-hebrew/hebrew-400.css';
import '@fontsource/ibm-plex-sans-hebrew/hebrew-500.css';
import '@fontsource/ibm-plex-sans-hebrew/hebrew-600.css';
import '@fontsource/ibm-plex-sans-hebrew/hebrew-700.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { detectLocale, loadLocale } from './i18n';
import './lib/motion';
import { unlockAudio } from './fx/sound';
import { initNative, isNative } from './native';
import { initCloud } from './state/cloud';
import { useSettings } from './state/settings';
import './styles/tokens.css';
import './styles/ui.css';
import './styles/cards.css';
import './styles/table.css';
import './styles/screens.css';
import './styles/fx.css';
import './styles/luxe.css';

async function boot() {
  const saved = useSettings.getState().locale;
  const locale = saved || detectLocale();
  if (!saved) useSettings.getState().setLocale(locale);
  await loadLocale(locale);

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

  unlockAudio();
  void initCloud();
  void initNative();
  // Inside the app the files already ship in the APK; a service worker would only serve stale copies after an update.
  if (import.meta.env.PROD && !isNative) registerSW({ immediate: true });
}

void boot();
