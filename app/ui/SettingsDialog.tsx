// Settings: a side menu of pages (tabs along the top on a phone), each page
// grouping its settings in cards. Every change applies at once and is saved
// locally.

import { type JSX, Scroll, signal, Text, View } from "nsh";
import { Dialog } from "nsh/base";
import { Button, IconButton, Segmented, Stepper, Toggle } from "./controls";
import { Icon, type IconName } from "./Icon";
import { formatNumber, LANGUAGES, lang, type Lang, t } from "./i18n";
import { phone } from "./layout";
import { Logo } from "./Logo";
import { DEFAULT_SETTINGS, FONT_SIZES, settings, settingsOpen, updateSettings } from "./state";
import { CODE_FONTS, palette, READING_FONTS } from "./theme";
import { checkForUpdates, installUpdate, openReleasePage, updateInfo, updateStatus } from "./updates";
import { VERSION } from "./version";

export type SettingsPage = "general" | "appearance" | "reading" | "documents" | "diagrams" | "updates" | "privacy" | "about";

const PAGES: { id: SettingsPage; icon: IconName }[] = [
  { id: "general", icon: "window" },
  { id: "appearance", icon: "palette" },
  { id: "reading", icon: "book" },
  { id: "documents", icon: "file" },
  { id: "diagrams", icon: "diagram" },
  { id: "updates", icon: "refresh" },
  { id: "privacy", icon: "shield" },
  { id: "about", icon: "info" },
];

export const settingsPage = signal<SettingsPage>("general");

/** Opens the settings, on `page` if given. */
export function openSettings(page?: SettingsPage) {
  if (page) settingsPage.set(page);
  settingsOpen.set(true);
}

function Group(props: { title?: string; hint?: string; children: JSX.Element | JSX.Element[] }) {
  const p = palette;
  return (
    <View style={{ gap: 8 }}>
      {props.title ? (
        <Text role="header" style={{ fontSize: 12, fontWeight: "700", color: p().textMuted, letterSpacing: 0.4, paddingHorizontal: 4 }}>
          {props.title}
        </Text>
      ) : null}
      <View style={{ backgroundColor: p().chrome, borderRadius: 12, borderWidth: 1, borderColor: p().divider, paddingHorizontal: 16, overflow: "hidden" }}>
        {/* The last row's divider is pushed out of the clipped card. */}
        <View style={{ marginBottom: -1 }}>{props.children}</View>
      </View>
      {props.hint ? <Text style={{ fontSize: 12, color: p().textMuted, lineHeight: 18, paddingHorizontal: 4 }}>{props.hint}</Text> : null}
    </View>
  );
}

/** One setting: its name and hint, and the control beside it (or below it when `stack`). */
function Row(props: { label: string; hint?: string; stack?: boolean; children?: JSX.Element | JSX.Element[] }) {
  const p = palette;
  return (
    <View
      style={{
        flexDirection: props.stack ? "column" : "row",
        alignItems: props.stack ? "stretch" : "center",
        justifyContent: "space-between",
        gap: props.stack ? 10 : 16,
        flexWrap: props.stack ? "nowrap" : "wrap",
        paddingVertical: 13,
        borderBottomWidth: 1,
        borderColor: p().divider,
      }}
    >
      <View style={{ flex: props.stack ? undefined : 1, minWidth: props.stack ? 0 : 200, gap: 2 }}>
        <Text style={{ fontSize: 14, fontWeight: "500", color: p().text }}>{props.label}</Text>
        {props.hint ? <Text style={{ fontSize: 12, color: p().textMuted, lineHeight: 17 }}>{props.hint}</Text> : null}
      </View>
      {props.children}
    </View>
  );
}

function Chips(props: { value: string; options: readonly { id: string; label: string; family: string }[]; onChange: (id: string) => void; label: string }) {
  const p = palette;
  return (
    <View accessibilityLabel={props.label} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {props.options.map((o) => (
        <View
          role="button"
          accessibilityLabel={o.label}
          accessibilityState={{ selected: props.value === o.id }}
          onPress={() => props.onChange(o.id)}
          style={{
            paddingHorizontal: 12,
            height: 30,
            borderRadius: 15,
            justifyContent: "center",
            borderWidth: 1,
            borderColor: props.value === o.id ? p().accent : p().border,
            backgroundColor: props.value === o.id ? p().accentSoft : "transparent",
            cursor: "pointer",
          }}
          hoverStyle={{ backgroundColor: props.value === o.id ? p().accentSoft : p().hover }}
        >
          <Text style={{ fontSize: 13, fontFamily: o.family, color: props.value === o.id ? p().accent : p().text }}>{o.label}</Text>
        </View>
      ))}
    </View>
  );
}

function NavItem(props: { page: (typeof PAGES)[number] }) {
  const p = palette;
  const on = () => settingsPage() === props.page.id;
  const label = () => t(`settings.page.${props.page.id}`);
  return (
    <View
      role="tab"
      accessibilityLabel={label()}
      accessibilityState={{ selected: on() }}
      onPress={() => settingsPage.set(props.page.id)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: 12,
        height: phone() ? 38 : 40,
        borderRadius: 10,
        backgroundColor: on() ? p().accentSoft : "transparent",
        cursor: "pointer",
      }}
      hoverStyle={{ backgroundColor: on() ? p().accentSoft : p().hover }}
    >
      <Icon name={props.page.icon} size={18} color={on() ? p().accent : p().textSoft} />
      <Text style={{ fontSize: 14, fontWeight: on() ? "700" : "500", color: on() ? p().accent : p().text }}>{label()}</Text>
    </View>
  );
}

function formatWhen(ms: number): string {
  if (!ms) return t("update.never");
  try {
    return new Date(ms).toLocaleString(lang());
  } catch {
    return new Date(ms).toISOString().slice(0, 16).replace("T", " ");
  }
}

function General() {
  const s = settings;
  return (
    <>
      <Group title={t("settings.language")}>
        <Row label={t("settings.language")}>
          <Segmented<Lang> label={t("settings.language")} value={lang()} onChange={(l) => lang.set(l)} options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))} />
        </Row>
      </Group>
      <Group title={t("settings.window")}>
        <Row label={t("settings.startMode")} hint={t("settings.startMode.hint")}>
          <Segmented
            label={t("settings.startMode")}
            value={s().startMode}
            onChange={(startMode) => updateSettings({ startMode })}
            options={[
              { value: "maximized", label: t("settings.startMode.maximized") },
              { value: "fullscreen", label: t("settings.startMode.fullscreen") },
              { value: "normal", label: t("settings.startMode.normal") },
            ]}
          />
        </Row>
        <Row label={t("settings.statusBar")} hint={t("settings.statusBar.hint")}>
          <Toggle label={t("settings.statusBar")} value={s().showStatusBar} onChange={(showStatusBar) => updateSettings({ showStatusBar })} />
        </Row>
      </Group>
      <Group title={t("settings.startup")}>
        <Row label={t("settings.restore")} hint={t("settings.restore.hint")}>
          <Toggle label={t("settings.restore")} value={s().restoreSession} onChange={(restoreSession) => updateSettings({ restoreSession })} />
        </Row>
        <Row label={t("settings.recentLimit")}>
          <Segmented
            label={t("settings.recentLimit")}
            value={String(s().recentLimit)}
            onChange={(v) => updateSettings({ recentLimit: Number(v) })}
            options={["5", "10", "20"].map((v) => ({ value: v, label: formatNumber(Number(v)) }))}
          />
        </Row>
      </Group>
    </>
  );
}

function Appearance() {
  const s = settings;
  return (
    <>
      <Group title={t("settings.theme")}>
        <Row label={t("settings.theme")} hint={t("settings.theme.hint")}>
          <Segmented
            label={t("settings.theme")}
            value={s().theme}
            onChange={(theme) => updateSettings({ theme })}
            options={[
              { value: "system", label: t("settings.theme.system") },
              { value: "light", label: t("settings.theme.light") },
              { value: "sepia", label: t("settings.theme.sepia") },
              { value: "dark", label: t("settings.theme.dark") },
            ]}
          />
        </Row>
      </Group>
      <Group title={t("settings.focus")}>
        <Row label={t("action.comfort")} hint={t("settings.comfort.hint")}>
          <Toggle label={t("action.comfort")} value={s().comfort} onChange={(comfort) => updateSettings({ comfort })} />
        </Row>
      </Group>
    </>
  );
}

function Reading() {
  const s = settings;
  return (
    <>
      <Group title={t("settings.text")}>
        <Row label={t("settings.fontSize")}>
          <Stepper
            label={t("settings.fontSize")}
            value={formatNumber(s().fontSize)}
            onDecrease={() => updateSettings({ fontSize: Math.max(FONT_SIZES.min, s().fontSize - 1) })}
            onIncrease={() => updateSettings({ fontSize: Math.min(FONT_SIZES.max, s().fontSize + 1) })}
          />
        </Row>
        <Row label={t("settings.lineHeight")}>
          <Stepper
            label={t("settings.lineHeight")}
            value={formatNumber(Math.round(s().lineHeight * 10) / 10)}
            onDecrease={() => updateSettings({ lineHeight: Math.max(1.2, Math.round((s().lineHeight - 0.1) * 10) / 10) })}
            onIncrease={() => updateSettings({ lineHeight: Math.min(2.6, Math.round((s().lineHeight + 0.1) * 10) / 10) })}
          />
        </Row>
        <Row label={t("settings.width")}>
          <Segmented
            label={t("settings.width")}
            value={s().width}
            onChange={(width) => updateSettings({ width })}
            options={[
              { value: "narrow", label: t("settings.width.narrow") },
              { value: "medium", label: t("settings.width.medium") },
              { value: "wide", label: t("settings.width.wide") },
              { value: "full", label: t("settings.width.full") },
            ]}
          />
        </Row>
      </Group>
      <Group title={t("settings.fonts")}>
        <Row stack label={t("settings.font")}>
          <Chips label={t("settings.font")} value={s().font} options={READING_FONTS} onChange={(font) => updateSettings({ font })} />
        </Row>
        <Row stack label={t("settings.codeFont")}>
          <Chips label={t("settings.codeFont")} value={s().codeFont} options={CODE_FONTS} onChange={(codeFont) => updateSettings({ codeFont })} />
        </Row>
      </Group>
      <Group title={t("settings.document")}>
        <Row label={t("settings.direction")} hint={t("settings.direction.hint")}>
          <Segmented
            label={t("settings.direction")}
            value={s().direction}
            onChange={(direction) => updateSettings({ direction })}
            options={[
              { value: "auto", label: t("settings.direction.auto") },
              { value: "rtl", label: t("settings.direction.rtl") },
              { value: "ltr", label: t("settings.direction.ltr") },
            ]}
          />
        </Row>
      </Group>
    </>
  );
}

function Documents() {
  const s = settings;
  return (
    <>
      <Group title={t("settings.files")}>
        <Row label={t("settings.watch")} hint={t("settings.watch.hint")}>
          <Toggle label={t("settings.watch")} value={s().watchFiles} onChange={(watchFiles) => updateSettings({ watchFiles })} />
        </Row>
        <Row label={t("settings.maxSize")} hint={t("settings.maxSize.hint")}>
          <Segmented
            label={t("settings.maxSize")}
            value={String(s().maxFileMB)}
            onChange={(v) => updateSettings({ maxFileMB: Number(v) })}
            options={["16", "64", "128", "256"].map((v) => ({ value: v, label: `${v} MB` }))}
          />
        </Row>
      </Group>
      <Group title={t("settings.images")}>
        <Row label={t("settings.remoteImages")} hint={t("settings.remoteImages.hint")}>
          <Toggle label={t("settings.remoteImages")} value={s().remoteImages} onChange={(remoteImages) => updateSettings({ remoteImages })} />
        </Row>
      </Group>
    </>
  );
}

function Diagrams() {
  const s = settings;
  return (
    <Group title={t("settings.page.diagrams")} hint={t("settings.diagrams.hint")}>
      <Row label={t("settings.diagramFit")} hint={t("settings.diagramFit.hint")}>
        <Segmented
          label={t("settings.diagramFit")}
          value={s().diagramFit}
          onChange={(diagramFit) => updateSettings({ diagramFit })}
          options={[
            { value: "fit", label: t("settings.diagramFit.fit") },
            { value: "actual", label: t("settings.diagramFit.actual") },
          ]}
        />
      </Row>
    </Group>
  );
}

function Updates() {
  const p = palette;
  const s = settings;
  const status = () => {
    switch (updateStatus()) {
      case "checking":
        return t("update.checking");
      case "available":
      case "downloading":
      case "portable":
        return t("update.available", { version: updateInfo()?.latest ?? "" });
      case "error":
        return t("update.failed");
      case "current":
        return t("update.upToDate", { version: VERSION });
      default:
        return t("update.current", { version: VERSION });
    }
  };
  const hasUpdate = () => updateStatus() === "available" || updateStatus() === "downloading" || updateStatus() === "portable";
  return (
    <>
      <Group>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, flexWrap: "wrap" }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: hasUpdate() ? p().accent : p().accentSoft }}>
            <Icon name={hasUpdate() ? "download" : updateStatus() === "error" ? "alert" : "check"} size={18} color={hasUpdate() ? p().onAccent : p().accent} />
          </View>
          <View style={{ flex: 1, minWidth: 160, gap: 2 }}>
            <Text style={{ fontSize: 14.5, fontWeight: "600", color: p().text }}>{status()}</Text>
            <Text style={{ fontSize: 12, color: p().textMuted }}>{t("update.lastCheck", { when: formatWhen(s().lastUpdateCheck) })}</Text>
          </View>
          {hasUpdate() ? (
            <Button compact kind="primary" icon="download" label={t("update.now")} onPress={installUpdate} />
          ) : (
            <Button compact icon="refresh" label={updateStatus() === "checking" ? t("update.checking") : t("update.check")} onPress={() => checkForUpdates(true)} />
          )}
        </View>
      </Group>
      <Group title={t("settings.page.updates")}>
        <Row label={t("settings.autoUpdate")} hint={t("settings.autoUpdate.hint")}>
          <Toggle label={t("settings.autoUpdate")} value={s().autoUpdate} onChange={(autoUpdate) => updateSettings({ autoUpdate })} />
        </Row>
        {s().skippedVersion ? (
          <Row label={t("settings.skipped", { version: s().skippedVersion })}>
            <Button compact kind="ghost" label={t("settings.skipped.clear")} onPress={() => updateSettings({ skippedVersion: "" })} />
          </Row>
        ) : null}
        {hasUpdate() ? (
          <Row label={t("update.releasePage")}>
            <Button compact kind="ghost" label={t("update.notes")} onPress={openReleasePage} />
          </Row>
        ) : null}
      </Group>
    </>
  );
}

function Privacy() {
  const p = palette;
  return (
    <Group title={t("settings.page.privacy")}>
      <View style={{ paddingVertical: 14, gap: 10 }}>
        <Text style={{ fontSize: 13.5, color: p().textSoft, lineHeight: 22 }}>{t("settings.privacy.text")}</Text>
        <Text style={{ fontSize: 13.5, color: p().textSoft, lineHeight: 22 }}>{t("settings.privacy.updates")}</Text>
      </View>
    </Group>
  );
}

function About() {
  const p = palette;
  return (
    <>
      <Group>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 18 }}>
          <Logo size={52} tile={p().accent} ink={p().dark ? "#06201D" : "#FFFFFF"} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 18, fontWeight: "700", color: p().text }}>{`${t("app.name")} · Nashir`}</Text>
            <Text style={{ fontSize: 13, color: p().textMuted }}>{t("settings.version", { version: VERSION })}</Text>
            <Text style={{ fontSize: 13, color: p().textSoft }}>{t("app.tagline")}</Text>
          </View>
        </View>
      </Group>
      <Group>
        <Row label={t("settings.reset")} hint={t("settings.reset.hint")}>
          <Button compact kind="danger" label={t("settings.reset")} onPress={() => updateSettings({ ...DEFAULT_SETTINGS, skippedVersion: settings().skippedVersion, lastUpdateCheck: settings().lastUpdateCheck })} />
        </Row>
      </Group>
    </>
  );
}

function pageBody() {
  switch (settingsPage()) {
    case "appearance":
      return <Appearance />;
    case "reading":
      return <Reading />;
    case "documents":
      return <Documents />;
    case "diagrams":
      return <Diagrams />;
    case "updates":
      return <Updates />;
    case "privacy":
      return <Privacy />;
    case "about":
      return <About />;
    default:
      return <General />;
  }
}

export function SettingsDialog() {
  const p = palette;
  return (
    <Dialog
      open={settingsOpen()}
      animation="fade"
      onOpenChange={(e) => settingsOpen.set(e.open)}
      backdropStyle={{ backgroundColor: p().overlay }}
      style={{
        width: 860,
        maxWidth: phone() ? "100%" : "94%",
        height: phone() ? "100%" : 640,
        maxHeight: phone() ? "100%" : "90%",
        alignSelf: "center",
        marginVertical: "auto",
        borderRadius: phone() ? 0 : 16,
        backgroundColor: p().page,
        borderWidth: 1,
        borderColor: p().border,
        overflow: "hidden",
        boxShadow: [{ x: 0, y: 18, blur: 48, color: p().shadow }],
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, height: 52, borderBottomWidth: 1, borderColor: p().divider }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icon name="settings" size={20} color={p().accent} />
          <Text role="header" style={{ fontSize: 17, fontWeight: "700", color: p().text }}>
            {t("settings.title")}
          </Text>
        </View>
        <IconButton icon="close" label={t("action.close")} onPress={() => settingsOpen.set(false)} />
      </View>
      <View style={{ flex: 1, flexDirection: phone() ? "column" : "row" }}>
        {phone() ? (
          <Scroll horizontal scrollbar={false} style={{ flexGrow: 0, borderBottomWidth: 1, borderColor: p().divider }} contentStyle={{ flexDirection: "row", gap: 4, padding: 6 }}>
            {PAGES.map((page) => (
              <NavItem page={page} />
            ))}
          </Scroll>
        ) : (
          <View style={{ width: 220, flexDirection: "row", backgroundColor: p().chrome }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Scroll scrollbar={false} style={{ flex: 1 }} contentStyle={{ gap: 2, padding: 10 }}>
                {PAGES.map((page) => (
                  <NavItem page={page} />
                ))}
              </Scroll>
              <Text style={{ fontSize: 11.5, color: p().textMuted, padding: 14, direction: "ltr", textAlign: "center" }}>{`Nashir ${VERSION}`}</Text>
            </View>
            <View style={{ width: 1, backgroundColor: p().divider }} />
          </View>
        )}
        <Scroll style={{ flex: 1 }} contentStyle={{ padding: phone() ? 14 : 24, gap: 20 }}>
          <Text role="header" style={{ fontSize: 22, fontWeight: "700", color: p().text }}>
            {t(`settings.page.${settingsPage()}`)}
          </Text>
          {pageBody()}
        </Scroll>
      </View>
    </Dialog>
  );
}
