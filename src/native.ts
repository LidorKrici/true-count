import { Capacitor } from '@capacitor/core';

/** True inside the Android (or later iOS) app shell, false on the website. */
export const isNative = Capacitor.isNativePlatform();

/**
 * Phone-app behaviour the website does not need: the hardware back button walks
 * back through screens and leaves the app from the first one, the status bar sits
 * transparent over the dark page, and the splash lifts once the first frame is up.
 * The plugins load only in the app, so the website bundle never fetches them.
 */
export async function initNative(): Promise<void> {
  if (!isNative) return;
  document.documentElement.classList.add('native');

  const [{ App }, { StatusBar, Style }, { SplashScreen }] = await Promise.all([
    import('@capacitor/app'),
    import('@capacitor/status-bar'),
    import('@capacitor/splash-screen'),
  ]);

  App.addListener('backButton', ({ canGoBack }) => {
    // An open dialog closes first, the way Android users expect.
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (dialog) return dialog.close();
    if (canGoBack && window.history.length > 1) window.history.back();
    else void App.exitApp();
  });

  await StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
  await StatusBar.setStyle({ style: Style.Dark }).catch(() => {});

  requestAnimationFrame(() => requestAnimationFrame(() => void SplashScreen.hide({ fadeOutDuration: 300 })));
}
