import type { CapacitorConfig } from '@capacitor/cli';

// The Android app is the same build as the website (dist/), served from inside the APK.
const config: CapacitorConfig = {
  // Permanent once the app is on Google Play: it is the package name stores and phones know it by.
  appId: 'io.github.lidorkrici.truecount',
  appName: 'True Count',
  webDir: 'dist',
  backgroundColor: '#0c0e12',
  android: {
    // The page draws its own dark background edge to edge; no white flash behind it.
    backgroundColor: '#0c0e12',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 900,
      launchAutoHide: true,
      launchFadeOutDuration: 300,
      backgroundColor: '#0c0e12',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      overlaysWebView: true,
      style: 'DARK',
      backgroundColor: '#00000000',
    },
  },
};

export default config;
