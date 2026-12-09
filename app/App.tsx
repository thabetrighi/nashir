// Nashir (ناشر): a native Markdown reader built on Native Shell.
//
// The entry module: the window, its layout, the application menu and
// keyboard shortcuts, file drops, and start-up (file association arguments
// and the restored session).

import { computed, effect, keymap, mount, platform, signal, Text, View } from "nsh";
import { currentWindow, isAvailable, Menu } from "nsh/desktop";
import { bookmarkCurrent, openDialog, stepHeading } from "./ui/actions";
import { CommandPalette, openPalette } from "./ui/Palette";
import { CloseConfirm, DocBar, Workspace } from "./ui/Editor";
import { EmptyState } from "./ui/EmptyState";
import { LANGUAGES, lang, t, uiRtl } from "./ui/i18n";
import { closeDrawer, compact, drawerOpen, insets, phone, sidebarVisible, toggleSidebar, trackTabForDrawer } from "./ui/layout";
import { launchPaths, markdownPaths } from "./ui/native";
import { ErrorView, LoadingView, Reader } from "./ui/Reader";
import { SearchBar } from "./ui/SearchBar";
import { openSettings, SettingsDialog } from "./ui/SettingsDialog";
import { Sidebar } from "./ui/Sidebar";
import {
  activeKey,
  activeTab,
  clearRecent,
  newDocument,
  pasteDocument,
  saveTab,
  setView,
  restoreDraft,
  closeTab,
  cycleTab,
  focusPath,
  loadPersisted,
  openPaths,
  openWelcome,
  recent,
  reloadTab,
  reopenClosed,
  searchOpen,
  settings,
  settingsOpen,
  startWatching,
  type StartMode,
  type ThemeChoice,
  toast,
  toasts,
  updateSettings,
  zoomText,
} from "./ui/state";
import { StatusBar } from "./ui/StatusBar";
import { palette } from "./ui/theme";
import { TITLE_BAR_HEIGHT, TitleBar } from "./ui/TitleBar";
import { UpdateBanner, UpdateNotes } from "./ui/UpdateBanner";
import { checkForUpdates, checkOnStart } from "./ui/updates";

const dropping = signal(false);

function Toasts() {
  const p = palette;
  return (
    <View style={{ position: "absolute", bottom: 44, start: 0, end: 0, alignItems: "center", gap: 8, pointerEvents: "box-none" }}>
      <Each of={toasts()} key={(x) => x.id}>
        {(item) => (
          <View
            role="alert"
            style={{
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 10,
              maxWidth: phone() ? 340 : 520,
              backgroundColor: item().tone === "error" ? p().danger : p().dark ? "#E6E8EB" : "#1C2127",
              boxShadow: [{ x: 0, y: 6, blur: 18, color: p().shadow }],
            }}
          >
            <Text style={{ color: item().tone === "error" ? "#FFFFFF" : p().dark ? "#111316" : "#FFFFFF", fontSize: 13.5 }}>{item().text}</Text>
          </View>
        )}
      </Each>
    </View>
  );
}

/** The main area: the active document, or the welcome screen. */
function Main() {
  // Re-create the reader when the tab, its status or its document change.
  const viewKey = computed(() => {
    const tab = activeTab();
    if (!tab) return "empty";
    // Editing keeps one editor alive across edits (each edit issues a new document id).
    if (tab.view !== "read" && tab.status === "ready") return `${tab.key}:${tab.view}`;
    return `${tab.key}:${tab.status}:${tab.meta?.id ?? ""}`;
  });
  const editable = computed(() => {
    const tab = activeTab();
    return tab && tab.status === "ready" && tab.meta && !tab.builtin ? tab.key : null;
  });
  return (
    <View style={{ flex: 1 }}>
      <Each of={editable() ? [editable()!] : []} key={(k: string) => k}>
        {() => <DocBar tab={activeTab()!} />}
      </Each>
      <Each of={[viewKey()]} key={(k: string) => k}>
        {() => {
          const tab = activeTab();
          if (!tab) return <EmptyState dropping={dropping()} />;
          if (tab.status === "loading") return <LoadingView />;
          if (tab.status === "error") return <ErrorView tab={activeTab()!} />;
          if (tab.view !== "read") return <Workspace tab={tab} tabNow={() => activeTab()!} />;
          return <Reader tab={activeTab()!} />;
        }}
      </Each>
      {/* Keyed by document: the bar lives as long as the search on that document. */}
      <Each of={searchOpen() && activeTab()?.meta ? [activeTab()!.meta!.id] : []} key={(id: number) => id}>
        {() => <SearchBar meta={activeTab()!.meta!} />}
      </Each>
    </View>
  );
}

function App() {
  const p = palette;
  const showSidebar = () => sidebarVisible() && !settings().comfort && !!activeTab()?.meta;
  effect(trackTabForDrawer);
  return (
    <View
      style={{ flex: 1, backgroundColor: p().chrome, direction: uiRtl() ? "rtl" : "ltr", paddingTop: insets().top, paddingBottom: insets().bottom, paddingLeft: insets().left, paddingRight: insets().right }}
      onFileDragEnter={() => dropping.set(true)}
      onFileDragLeave={() => dropping.set(false)}
      onFileDrop={(e) => {
        dropping.set(false);
        const paths = markdownPaths(e.uris);
        const skipped = e.uris.length - paths.length;
        if (paths.length) openPaths(paths);
        if (skipped > 0) toast(t("error.notMarkdown", { n: skipped }), "error");
      }}
    >
      <TitleBar />
      <UpdateBanner />
      <View style={{ flex: 1, flexDirection: "row" }}>
        {showSidebar() && !compact() ? (
          <Each of={[`${activeKey()}:${activeTab()?.meta?.id}`]} key={(k: string) => k}>
            {() => <Sidebar tab={activeTab()!} meta={activeTab()!.meta!} />}
          </Each>
        ) : null}
        <Main />
        {showSidebar() && compact() ? (
          <View style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, flexDirection: "row" }}>
            <Each of={[`${activeKey()}:${activeTab()?.meta?.id}`]} key={(k: string) => k}>
              {() => <Sidebar tab={activeTab()!} meta={activeTab()!.meta!} drawer />}
            </Each>
            <View role="button" accessibilityLabel={t("action.close")} onPress={closeDrawer} style={{ flex: 1, backgroundColor: p().overlay }} />
          </View>
        ) : null}
      </View>
      {settings().comfort || !settings().showStatusBar ? null : <StatusBar />}
      {dropping() && activeTab() ? (
        <View
          style={{ pointerEvents: "none", position: "absolute", top: TITLE_BAR_HEIGHT, start: 0, end: 0, bottom: 0, backgroundColor: p().overlay, alignItems: "center", justifyContent: "center" }}
        >
          <View style={{ paddingHorizontal: 28, paddingVertical: 18, borderRadius: 14, backgroundColor: p().page, borderWidth: 2, borderStyle: "dashed", borderColor: p().accent }}>
            <Text style={{ fontSize: 16, fontWeight: "600", color: p().accent }}>{t("empty.drop")}</Text>
          </View>
        </View>
      ) : null}
      <Toasts />
      <SettingsDialog />
      <CloseConfirm />
      <CommandPalette />
      <UpdateNotes />
    </View>
  );
}

// ------------------------------------------------------------- menu & keys

function themeItem(value: ThemeChoice, label: string) {
  return { label, checked: settings().theme === value, onSelect: () => updateSettings({ theme: value }) };
}

effect(() => {
  if (!isAvailable) return;
  const mac = platform.os === "macos";
  const tab = activeTab();
  Menu.setApplicationMenu([
    {
      label: t("menu.file"),
      submenu: [
        { label: t("action.new"), shortcut: "mod+n", onSelect: () => newDocument() },
        { label: t("action.paste"), shortcut: "mod+shift+v", onSelect: () => pasteDocument() },
        { label: `${t("action.open")}…`, shortcut: "mod+o", onSelect: openDialog },
        { label: t("action.palette"), shortcut: "mod+p", onSelect: openPalette },
        { label: t("action.save"), shortcut: "mod+s", disabled: !tab || tab.builtin, onSelect: () => tab && saveTab(tab.key) },
        { label: t("action.saveAs"), shortcut: "mod+shift+s", disabled: !tab || tab.builtin, onSelect: () => tab && saveTab(tab.key, true) },
        {
          label: t("menu.recent"),
          submenu: [
            ...recent()
              .slice(0, 10)
              .map((r) => ({ label: r.name, onSelect: () => openPaths([r.path]) })),
            { type: "separator" as const },
            { label: t("menu.clearRecent"), disabled: recent().length === 0, onSelect: clearRecent },
          ],
        },
        { label: t("action.reopenClosed"), shortcut: "mod+shift+t", onSelect: reopenClosed },
        { label: t("action.reload"), shortcut: "mod+shift+r", disabled: !tab || tab.builtin, onSelect: () => tab && reloadTab(tab.key) },
        { type: "separator" as const },
        { label: t("action.toggleEdit"), shortcut: "mod+e", disabled: !tab?.meta || tab.builtin, onSelect: () => tab && setView(tab.key, tab.view === "read" ? "split" : "read") },
        { label: t("action.closeTab"), shortcut: "mod+w", disabled: !tab, onSelect: () => tab && closeTab(tab.key, true) },
        !mac && { type: "separator" as const },
        { role: "quit" as const, label: t("action.quit") },
      ],
    },
    {
      label: t("menu.edit"),
      submenu: [
        { role: "copy" as const },
        { role: "selectAll" as const },
        { type: "separator" as const },
        { label: t("action.search"), shortcut: "mod+f", disabled: !tab?.meta, onSelect: () => searchOpen.set(true) },
      ],
    },
    {
      label: t("menu.view"),
      submenu: [
        { label: t("action.sidebar"), shortcut: "mod+b", checked: settings().sidebar, onSelect: toggleSidebar },
        { label: t("action.comfort"), shortcut: "mod+shift+m", checked: settings().comfort, onSelect: () => updateSettings({ comfort: !settings().comfort }) },
        { type: "separator" as const },
        { label: t("action.zoomIn"), shortcut: "mod+plus", onSelect: () => zoomText(1) },
        { label: t("action.zoomOut"), shortcut: "mod+minus", onSelect: () => zoomText(-1) },
        { label: t("action.zoomReset"), shortcut: "mod+0", onSelect: () => zoomText(0) },
        { type: "separator" as const },
        {
          label: t("settings.theme"),
          submenu: [
            themeItem("system", t("settings.theme.system")),
            themeItem("light", t("settings.theme.light")),
            themeItem("sepia", t("settings.theme.sepia")),
            themeItem("dark", t("settings.theme.dark")),
          ],
        },
        {
          label: t("settings.language"),
          submenu: LANGUAGES.map((l) => ({ label: l.name, checked: lang() === l.code, onSelect: () => lang.set(l.code) })),
        },
        { role: "toggleFullScreen" as const, label: t("action.fullscreen") },
        { type: "separator" as const },
        { label: `${t("action.settings")}…`, shortcut: "mod+,", onSelect: () => openSettings() },
      ],
    },
    {
      label: t("menu.go"),
      submenu: [
        { label: t("action.nextTab"), shortcut: "ctrl+tab", onSelect: () => cycleTab(1) },
        { label: t("action.prevTab"), shortcut: "ctrl+shift+tab", onSelect: () => cycleTab(-1) },
        { type: "separator" as const },
        { label: t("action.nextHeading"), shortcut: "alt+down", disabled: !tab?.meta, onSelect: () => stepHeading(1) },
        { label: t("action.prevHeading"), shortcut: "alt+up", disabled: !tab?.meta, onSelect: () => stepHeading(-1) },
        { label: t("action.bookmark"), shortcut: "mod+d", disabled: !tab?.meta || tab.builtin, onSelect: bookmarkCurrent },
      ],
    },
    {
      label: t("menu.help"),
      submenu: [
        { label: t("action.welcome"), shortcut: "f1", onSelect: openWelcome },
        { label: t("action.checkUpdates"), onSelect: () => checkForUpdates(true) },
        { label: t("settings.about"), onSelect: () => openSettings("about") },
      ],
    },
  ]);
});

// Keyboard shortcuts. The keymap is the single place they run: NSH gives a
// keymap binding precedence over a menu item's shortcut of the same keys,
// so the menu above only displays them.
keymap.bind({
  "mod+o": () => openDialog(),
  "mod+p": () => openPalette(),
  "mod+shift+p": () => openPalette(),
  "mod+k": () => openPalette(),
  "mod+n": () => newDocument(),
  "mod+shift+v": () => pasteDocument(),
  "mod+s": () => {
    const tab = activeTab();
    if (tab && !tab.builtin) saveTab(tab.key);
  },
  "mod+shift+s": () => {
    const tab = activeTab();
    if (tab && !tab.builtin) saveTab(tab.key, true);
  },
  "mod+e": () => {
    const tab = activeTab();
    if (tab && tab.meta && !tab.builtin) setView(tab.key, tab.view === "read" ? "split" : "read");
  },
  "mod+f": () => activeTab()?.meta && searchOpen.set(true),
  "mod+b": toggleSidebar,
  "mod+shift+m": () => updateSettings({ comfort: !settings().comfort }),
  "mod+plus": () => zoomText(1),
  "mod+minus": () => zoomText(-1),
  "mod+0": () => zoomText(0),
  "mod+w": () => {
    const tab = activeTab();
    if (tab) closeTab(tab.key, true);
  },
  "mod+shift+t": () => reopenClosed(),
  "mod+shift+r": () => {
    const tab = activeTab();
    if (tab && !tab.builtin) reloadTab(tab.key);
  },
  "ctrl+tab": () => cycleTab(1),
  "ctrl+shift+tab": () => cycleTab(-1),
  "alt+down": () => stepHeading(1),
  "alt+up": () => stepHeading(-1),
  "mod+d": () => bookmarkCurrent(),
  "mod+,": () => openSettings(),
  f1: () => openWelcome(),
});

// The window: our own title bar, and the document's name as the title.
// The title bar (hidden, our own) and the start-up mode come from nsh.json's `window`.
function applyStartMode(mode: StartMode) {
  if (!isAvailable) return;
  try {
    currentWindow().setMode(mode === "fullscreen" ? "fullScreen" : mode === "normal" ? "normal" : "maximized");
  } catch {
    // A host without window modes keeps its window as it is.
  }
}

effect(() => {
  if (!isAvailable) return;
  const tab = activeTab();
  currentWindow().set({ title: tab ? `${tab.name} — ${t("app.name")}` : t("app.name") });
});

// ------------------------------------------------------------- start-up

async function start() {
  const session = await loadPersisted();
  applyStartMode(settings().startMode);
  const launched = launchPaths();
  if (session.tabs.length) {
    const drafts = session.tabs.filter((x) => x.draft !== undefined);
    const clean = session.tabs.filter((x) => x.draft === undefined && x.path);
    const pinned = clean.filter((x) => x.pinned).map((x) => x.path);
    const rest = clean.filter((x) => !x.pinned).map((x) => x.path);
    for (const d of drafts) await restoreDraft(d);
    if (pinned.length) await openPaths(pinned, { focus: false, pinned: true });
    if (rest.length) await openPaths(rest, { focus: false });
    if (session.active) focusPath(session.active);
    else if (drafts.length) toast(t("doc.restored"));
  }
  if (launched.length) {
    await openPaths(launched);
  } else if (!session.tabs.length && recent().length === 0) {
    // First run: show the guided tour.
    await openWelcome();
  }
  startWatching();
  setTimeout(checkOnStart, 4000);
}

start();
mount(App);
