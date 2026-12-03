// Responsive layout: one place that decides how the interface adapts to the
// window (desktop, narrow window, tablet, phone) and to touch input.

import { platform, safeArea, signal, windowSize } from "nsh";
import { activeKey, settings, updateSettings } from "./state";

/** Touch devices (iOS, Android): larger targets, no hover-only controls. */
export const touch = !platform.desktop;

export const width = () => windowSize().width;
/** Narrow windows and tablets in portrait: the sidebar becomes a drawer. */
export const compact = () => width() < 820;
/** Phones: tighter chrome, fewer secondary controls. */
export const phone = () => width() < 560;

/** Horizontal page padding for the document. */
export const pagePadding = () => (phone() ? 16 : compact() ? 28 : 40);
/** The smallest comfortable hit target. */
export const hitSize = () => (touch ? 44 : 0);

/** Whether the compact sidebar drawer is open (the desktop uses `settings.sidebar`). */
export const drawerOpen = signal(false);

export const sidebarVisible = () => (compact() ? drawerOpen() : settings().sidebar);

export function toggleSidebar() {
  if (compact()) drawerOpen.set(!drawerOpen());
  else updateSettings({ sidebar: !settings().sidebar });
}

export function closeDrawer() {
  if (compact()) drawerOpen.set(false);
}

/** Insets of the system bars (notch, home indicator); zero on desktops. */
export const insets = () => safeArea();

// A drawer left open would cover a new document: close it when the tab changes.
let lastKey: string | null | undefined;
export function trackTabForDrawer() {
  const key = activeKey();
  if (key !== lastKey) {
    lastKey = key;
    drawerOpen.set(false);
  }
}
