// Updates: asks GitHub Releases whether a newer Nashir exists, shows it, and
// installs it (see app/native/src/updates.rs). Nothing is sent but the
// request for the latest release; the download is checked against the
// release's published SHA-256 before it is run.

import { openUrl, signal } from "nsh";
import { t } from "./i18n";
import { settings, toast, updateSettings } from "./state";
import { Updates } from "nashir/native";
import { VERSION } from "./version";

export interface UpdateInfo {
  current: string;
  latest: string;
  available: boolean;
  notes: string;
  page: string;
  asset: string | null;
  url: string | null;
  size: number;
  sums: string[];
}

export type UpdateStatus = "idle" | "checking" | "current" | "available" | "downloading" | "portable" | "error";

export const updateStatus = signal<UpdateStatus>("idle");
export const updateInfo = signal<UpdateInfo | null>(null);
export const updateError = signal("");
/** The banner was closed for this session. */
export const updateDismissed = signal(false);
export const notesOpen = signal(false);

const SIX_HOURS = 6 * 60 * 60 * 1000;

/** Whether the banner shows: an update that was not skipped or dismissed. */
export const bannerVisible = (): boolean =>
  (updateStatus() === "available" || updateStatus() === "downloading" || updateStatus() === "portable") &&
  !updateDismissed();

/** Checks for an update. `manual` reports every outcome and ignores a skipped version. */
export async function checkForUpdates(manual: boolean): Promise<void> {
  if (updateStatus() === "checking" || updateStatus() === "downloading") return;
  updateStatus.set("checking");
  try {
    const info = JSON.parse(await Updates.check(VERSION)) as UpdateInfo;
    updateSettings({ lastUpdateCheck: Date.now() });
    if (info.available && (manual || info.latest !== settings().skippedVersion)) {
      updateInfo.set(info);
      updateDismissed.set(false);
      updateStatus.set("available");
      if (manual) toast(t("update.available", { version: info.latest }));
    } else {
      updateInfo.set(info);
      updateStatus.set("current");
      if (manual) toast(t("update.upToDate", { version: VERSION }));
    }
  } catch (e) {
    updateError.set(String(e));
    updateStatus.set("error");
    if (manual) toast(t("update.failed"), "error");
  }
}

/** The start-up check: at most every six hours, and only if allowed. */
export function checkOnStart(): void {
  const s = settings();
  if (!s.autoUpdate || Date.now() - s.lastUpdateCheck < SIX_HOURS) return;
  void checkForUpdates(false);
}

/** Downloads, verifies and starts the installer. */
export async function installUpdate(): Promise<void> {
  const info = updateInfo();
  if (!info || !info.url || !info.asset) {
    if (info?.page) openUrl(info.page).catch(() => undefined);
    return;
  }
  updateStatus.set("downloading");
  try {
    await Updates.install(info.url, info.asset, info.sums);
    // On an installed copy the installer closes and restarts the app.
  } catch (e) {
    const message = String(e);
    if (message.includes("portable")) {
      updateStatus.set("portable");
      if (info.page) openUrl(info.page).catch(() => undefined);
    } else {
      updateError.set(message);
      updateStatus.set("error");
      toast(t(message.includes("verify") ? "update.unverified" : "update.failed"), "error");
    }
  }
}

/** Ignores this version: no banner until a newer one is published. */
export function skipUpdate(): void {
  const info = updateInfo();
  if (info) updateSettings({ skippedVersion: info.latest });
  updateDismissed.set(true);
}

export function openReleasePage(): void {
  const page = updateInfo()?.page;
  if (page) openUrl(page).catch(() => undefined);
}
