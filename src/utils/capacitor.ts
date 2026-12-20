import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';

/**
 * Configures native Android status bar so it never overlaps the app header.
 * Safe no-op on Web / PWA.
 */
export async function configureNativeChrome(): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform()) return;
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setBackgroundColor({ color: '#FFFFFF' });
    await StatusBar.setStyle({ style: Style.Light });
  } catch {
    // Plugin unavailable or running in browser
  }
}
