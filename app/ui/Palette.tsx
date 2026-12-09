// The command palette (Ctrl+P): one box to run a command, jump to a heading,
// switch to an open document or open a recent file.

import { computed, keymap, signal, Text, View } from "nsh";
import { Dialog, Input } from "nsh/base";
import { openDialog } from "./actions";
import { Icon, type IconName } from "./Icon";
import { t } from "./i18n";
import { phone, toggleSidebar } from "./layout";
import { scrollToSection } from "./Reader";
import {
  activeKey,
  activeTab,
  newDocument,
  openPaths,
  pasteDocument,
  recent,
  saveTab,
  searchOpen,
  settings,
  setView,
  tabs,
  updateSettings,
  zoomText,
} from "./state";
import { openSettings } from "./SettingsDialog";
import { palette } from "./theme";

export const paletteOpen = signal(false);
const query = signal("");
const selected = signal(0);

interface Item {
  group: string;
  icon: IconName;
  label: string;
  hint?: string;
  run: () => void;
}

function commands(): Item[] {
  const tab = activeTab();
  const doc = !!tab?.meta && !tab.builtin;
  const c = t("palette.commands");
  const list: Item[] = [
    { group: c, icon: "file", label: t("action.new"), hint: "Ctrl+N", run: () => void newDocument() },
    { group: c, icon: "copy", label: t("action.paste"), hint: "Ctrl+Shift+V", run: () => void pasteDocument() },
    { group: c, icon: "open", label: t("action.open"), hint: "Ctrl+O", run: () => void openDialog() },
  ];
  if (doc && tab) {
    list.push(
      { group: c, icon: "save", label: t("action.save"), hint: "Ctrl+S", run: () => void saveTab(tab.key) },
      { group: c, icon: "save", label: t("action.saveAs"), hint: "Ctrl+Shift+S", run: () => void saveTab(tab.key, true) },
      { group: c, icon: "book", label: `${t("view.label")}: ${t("view.read")}`, run: () => void setView(tab.key, "read") },
      { group: c, icon: "split", label: `${t("view.label")}: ${t("view.split")}`, run: () => void setView(tab.key, "split") },
      { group: c, icon: "edit", label: `${t("view.label")}: ${t("view.edit")}`, hint: "Ctrl+E", run: () => void setView(tab.key, "edit") },
    );
  }
  if (tab?.meta) list.push({ group: c, icon: "search", label: t("action.search"), hint: "Ctrl+F", run: () => searchOpen.set(true) });
  list.push(
    { group: c, icon: "sidebar", label: t("action.sidebar"), hint: "Ctrl+B", run: toggleSidebar },
    { group: c, icon: "text", label: t("action.comfort"), hint: "Ctrl+Shift+M", run: () => updateSettings({ comfort: !settings().comfort }) },
    { group: c, icon: "zoomIn", label: t("action.zoomIn"), hint: "Ctrl++", run: () => zoomText(1) },
    { group: c, icon: "zoomOut", label: t("action.zoomOut"), hint: "Ctrl+-", run: () => zoomText(-1) },
    { group: c, icon: "sun", label: t("settings.theme.light"), run: () => updateSettings({ theme: "light" }) },
    { group: c, icon: "palette", label: t("settings.theme.sepia"), run: () => updateSettings({ theme: "sepia" }) },
    { group: c, icon: "moon", label: t("settings.theme.dark"), run: () => updateSettings({ theme: "dark" }) },
    { group: c, icon: "settings", label: t("action.settings"), hint: "Ctrl+,", run: () => openSettings() },
  );
  return list;
}

function everything(): Item[] {
  const list = commands();
  const meta = activeTab()?.meta;
  if (meta) {
    for (const h of meta.outline) {
      list.push({ group: t("palette.headings"), icon: "list", label: `${"  ".repeat(Math.max(0, h.level - 1))}${h.text}`, run: () => scrollToSection(h.section) });
    }
  }
  for (const tab of tabs()) {
    list.push({ group: t("palette.tabs"), icon: "file", label: tab.name, run: () => activeKey.set(tab.key) });
  }
  const open = new Set(tabs().map((x) => x.path));
  for (const r of recent().slice(0, 12)) {
    if (!open.has(r.path)) list.push({ group: t("palette.files"), icon: "folder", label: r.name, hint: r.path, run: () => void openPaths([r.path]) });
  }
  return list;
}

const results = computed(() => {
  const q = query().trim().toLowerCase();
  const all = everything();
  if (!q) return all.filter((x) => x.group === t("palette.commands")).slice(0, 8).concat(all.filter((x) => x.group === t("palette.tabs")).slice(0, 4));
  const words = q.split(/\s+/);
  return all.filter((x) => words.every((w) => x.label.toLowerCase().includes(w))).slice(0, 40);
});

export function closePalette() {
  paletteOpen.set(false);
  query.set("");
  selected.set(0);
}

export function openPalette() {
  query.set("");
  selected.set(0);
  paletteOpen.set(true);
}

function choose(item: Item | undefined) {
  if (!item) return;
  closePalette();
  // After the dialog is gone, so a dialog the command opens is not closed with it.
  setTimeout(item.run, 0);
}

function move(dir: number) {
  const n = results().length;
  if (n) selected.set((selected() + dir + n) % n);
}

function PaletteBody() {
  const p = palette;
  keymap.bind({ escape: closePalette, down: () => move(1), up: () => move(-1), "ctrl+n": () => move(1), "ctrl+p": () => move(-1) }, { when: "always" });
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, height: 52, borderBottomWidth: 1, borderColor: p().divider }}>
        <Icon name="command" size={19} color={p().accent} />
        <Input
          testID="palette-input"
          accessibilityLabel={t("action.palette")}
          autoFocus
          value={query()}
          placeholder={t("palette.placeholder")}
          onChange={(e) => {
            query.set(e.value);
            selected.set(0);
          }}
          onSubmit={() => choose(results()[selected()])}
          submitBehavior="submit"
          style={{ flex: 1, height: 36, fontSize: 15.5, color: p().text, writingDirection: "auto", textAlign: "auto" }}
        />
        <View style={{ paddingHorizontal: 7, height: 22, borderRadius: 6, borderWidth: 1, borderColor: p().border, justifyContent: "center" }}>
          <Text style={{ fontSize: 11, color: p().textMuted }}>Esc</Text>
        </View>
      </View>
      <View style={{ maxHeight: 420, paddingVertical: 6 }}>
        {results().length === 0 ? <Text style={{ padding: 18, fontSize: 14, color: p().textMuted, textAlign: "center" }}>{t("palette.empty")}</Text> : null}
        {results().map((item, i) => (
          <>
            {i === 0 || results()[i - 1].group !== item.group ? (
              <Text style={{ fontSize: 11.5, fontWeight: "700", color: p().textMuted, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 4 }}>{item.group}</Text>
            ) : null}
            <View
              role="button"
              accessibilityLabel={item.label.trim()}
              onPress={() => choose(item)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                marginHorizontal: 6,
                paddingHorizontal: 12,
                height: 38,
                borderRadius: 9,
                backgroundColor: selected() === i ? p().selected : "transparent",
                cursor: "pointer",
              }}
              hoverStyle={{ backgroundColor: p().hover }}
            >
              <Icon name={item.icon} size={17} color={selected() === i ? p().accent : p().textSoft} />
              <Text style={{ flex: 1, fontSize: 14, color: p().text, numberOfLines: 1, writingDirection: "auto" }}>{item.label}</Text>
              {item.hint && !phone() ? <Text style={{ fontSize: 12, color: p().textMuted, numberOfLines: 1, maxWidth: 220, direction: "ltr" }}>{item.hint}</Text> : null}
            </View>
          </>
        ))}
      </View>
    </>
  );
}

export function CommandPalette() {
  const p = palette;
  return (
    <Dialog
      open={paletteOpen()}
      animation="fade"
      onOpenChange={(e) => {
        if (!e.open) closePalette();
      }}
      backdropStyle={{ backgroundColor: p().overlay }}
      style={{
        width: 640,
        maxWidth: "94%",
        alignSelf: "center",
        marginTop: phone() ? 24 : 90,
        marginBottom: "auto",
        borderRadius: 16,
        backgroundColor: p().page,
        borderWidth: 1,
        borderColor: p().border,
        overflow: "hidden",
        boxShadow: [{ x: 0, y: 18, blur: 48, color: p().shadow }],
      }}
    >
      {paletteOpen() ? <PaletteBody /> : null}
    </Dialog>
  );
}
