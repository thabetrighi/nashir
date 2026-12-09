// Editing: the document bar (view, save), a formatting toolbar and the
// Markdown source, shown beside a live preview or alone.

import { computed, Scroll, signal, Text, View } from "nsh";
import { Dialog, Input } from "nsh/base";
import { Button } from "./controls";
import { CODE_BLOCK, DIAGRAM, type Edit, heading, insertBlock, link, linePrefix, ordered, TABLE, wrap } from "./format";
import { Icon, type IconName } from "./Icon";
import { formatNumber, t } from "./i18n";
import { compact, phone } from "./layout";
import { Reader } from "./Reader";
import {
  closeConfirm,
  discardAndClose,
  discardChanges,
  draftText,
  type DocView,
  editText,
  saveAndClose,
  saveTab,
  setView,
  type Tab,
  tabs,
} from "./state";
import { palette, readingFont } from "./theme";
import { settings } from "./state";

function ViewTab(props: { view: DocView; icon: IconName; label: string; current: () => DocView; onPick: (v: DocView) => void }) {
  const p = palette;
  const on = () => props.current() === props.view;
  return (
    <View
      role="button"
      accessibilityLabel={props.label}
      accessibilityState={{ selected: on() }}
      onPress={() => props.onPick(props.view)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
        height: 32,
        paddingHorizontal: phone() ? 10 : 13,
        borderRadius: 8,
        backgroundColor: on() ? p().page : "transparent",
        borderWidth: on() ? 1 : 0,
        borderColor: p().border,
        cursor: "pointer",
      }}
      hoverStyle={{ backgroundColor: on() ? p().page : p().hover }}
    >
      <Icon name={props.icon} size={16} color={on() ? p().accent : p().textSoft} />
      {phone() && !on() ? null : <Text style={{ fontSize: 13, fontWeight: on() ? "600" : "500", color: on() ? p().text : p().textSoft }}>{props.label}</Text>}
    </View>
  );
}

/** The bar above an editable document: how it shows, its state, and saving. */
export function DocBar(props: { tab: Tab }) {
  const p = palette;
  const tab = () => tabs().find((x) => x.key === props.tab.key) ?? props.tab;
  const pick = (v: DocView) => setView(tab().key, v);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: phone() ? 8 : 16,
        height: 48,
        borderBottomWidth: 1,
        borderColor: p().divider,
        backgroundColor: p().chrome,
      }}
    >
      <View
        accessibilityLabel={t("view.label")}
        style={{ flexDirection: "row", alignItems: "center", gap: 2, padding: 3, borderRadius: 11, backgroundColor: p().panel, borderWidth: 1, borderColor: p().divider }}
      >
        <ViewTab view="read" icon="book" label={t("view.read")} current={() => tab().view} onPick={pick} />
        {compact() ? null : <ViewTab view="split" icon="split" label={t("view.split")} current={() => tab().view} onPick={pick} />}
        <ViewTab view="edit" icon="edit" label={t("view.edit")} current={() => tab().view} onPick={pick} />
      </View>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minWidth: 0 }}>
        {phone() ? null : (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              paddingHorizontal: 10,
              height: 26,
              borderRadius: 13,
              backgroundColor: tab().dirty ? p().warningSoft : p().accentSoft,
            }}
          >
            <Icon name={tab().dirty ? "edit" : "check"} size={13} color={tab().dirty ? p().warningText : p().accent} strokeWidth={2} />
            <Text style={{ fontSize: 12, fontWeight: "600", color: tab().dirty ? p().warningText : p().accent }}>
              {tab().dirty ? t("doc.unsaved") : tab().untitled ? t("doc.notSaved") : t("doc.saved")}
            </Text>
          </View>
        )}
      </View>
      {tab().dirty && !tab().untitled && !phone() ? <Button compact kind="ghost" label={t("action.discardChanges")} onPress={() => discardChanges(tab().key)} /> : null}
      <Button compact kind={tab().dirty || tab().untitled ? "primary" : "secondary"} icon="save" label={t("action.save")} hint={phone() ? undefined : "Ctrl+S"} onPress={() => saveTab(tab().key)} />
    </View>
  );
}

interface Tool {
  id: string;
  label: string;
  glyph?: string;
  icon?: IconName;
  apply: (text: string, sel: { start: number; end: number }) => Edit;
}

const TOOLS: (Tool | "|")[] = [
  { id: "bold", label: "fmt.bold", icon: "bold", apply: (x, s) => wrap(x, s, "**", "**", t("fmt.text")) },
  { id: "italic", label: "fmt.italic", icon: "italic", apply: (x, s) => wrap(x, s, "*", "*", t("fmt.text")) },
  { id: "strike", label: "fmt.strike", icon: "strike", apply: (x, s) => wrap(x, s, "~~", "~~", t("fmt.text")) },
  "|",
  { id: "heading", label: "fmt.heading", icon: "heading", apply: heading },
  { id: "quote", label: "fmt.quote", icon: "quote", apply: (x, s) => linePrefix(x, s, "> ") },
  { id: "list", label: "fmt.list", icon: "list", apply: (x, s) => linePrefix(x, s, "- ") },
  { id: "ordered", label: "fmt.ordered", icon: "ordered", apply: ordered },
  { id: "task", label: "fmt.task", icon: "task", apply: (x, s) => linePrefix(x, s, "- [ ] ") },
  "|",
  { id: "code", label: "fmt.code", icon: "code", apply: (x, s) => wrap(x, s, "`", "`", "code") },
  { id: "codeBlock", label: "fmt.codeBlock", icon: "codeBlock", apply: (x, s) => insertBlock(x, s, CODE_BLOCK, [4, 4]) },
  { id: "link", label: "fmt.link", icon: "link", apply: (x, s) => link(x, s, t("fmt.linkText")) },
  { id: "image", label: "fmt.image", icon: "image", apply: (x, s) => link(x, s, t("fmt.imageAlt"), true) },
  { id: "table", label: "fmt.table", icon: "table", apply: (x, s) => insertBlock(x, s, TABLE, [2, 3]) },
  { id: "diagram", label: "fmt.diagram", icon: "diagram", apply: (x, s) => insertBlock(x, s, DIAGRAM) },
  { id: "rule", label: "fmt.rule", icon: "divider", apply: (x, s) => insertBlock(x, s, "---") },
];

function ToolButton(props: { tool: Tool; onApply: (tool: Tool) => void }) {
  const p = palette;
  const tool = props.tool;
  return (
    <View
      role="button"
      accessibilityLabel={t(tool.label)}
      onPress={() => props.onApply(tool)}
      style={{ width: 34, height: 34, borderRadius: 8, alignItems: "center", justifyContent: "center", cursor: "pointer" }}
      hoverStyle={{ backgroundColor: p().hover }}
      activeStyle={{ backgroundColor: p().pressed }}
    >
      <Icon name={tool.icon!} size={18} color={p().textSoft} />
    </View>
  );
}

/** The Markdown source of a tab, with its formatting toolbar. */
function SourcePane(props: { tab: Tab }) {
  const p = palette;
  const key = props.tab.key;
  const text = signal(draftText(key));
  const range = signal<{ start: number; end?: number } | undefined>(undefined);
  let sel = { start: 0, end: 0 };
  const stats = computed(() => {
    const v = text();
    return { words: (v.match(/\S+/g) ?? []).length, chars: v.length, lines: v ? v.split("\n").length : 0 };
  });

  const apply = (tool: Tool) => {
    const done = tool.apply(text(), sel);
    text.set(done.text);
    editText(key, done.text);
    sel = { start: done.start, end: done.end };
    range.set({ start: done.start, end: done.end });
  };

  return (
    <View style={{ flex: 1, minWidth: 0, backgroundColor: p().page }}>
      <Scroll horizontal scrollbar={false} style={{ flexGrow: 0, borderBottomWidth: 1, borderColor: p().divider, backgroundColor: p().panel }} contentStyle={{ flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 10, paddingVertical: 5, direction: "ltr" }}>
        {TOOLS.map((tool) =>
          tool === "|" ? <View style={{ width: 1, height: 18, backgroundColor: p().divider, marginHorizontal: 4 }} /> : <ToolButton tool={tool} onApply={apply} />,
        )}
      </Scroll>
      <Input
        testID="editor"
        accessibilityLabel={t("view.edit")}
        multiline
        autoFocus
        autoCorrect={false}
        autoCapitalize="none"
        value={text()}
        selectedRange={range()}
        placeholder={t("editor.placeholder")}
        onChange={(e) => {
          text.set(e.value);
          editText(key, e.value);
        }}
        onSelectionChange={(e) => {
          sel = { start: e.start, end: e.end };
          if (range()) range.set(undefined);
        }}
        style={{
          flex: 1,
          paddingHorizontal: phone() ? 16 : 36,
          paddingVertical: phone() ? 14 : 28,
          fontSize: Math.max(14, settings().fontSize - 1),
          lineHeight: Math.round(Math.max(14, settings().fontSize - 1) * settings().lineHeight),
          fontFamily: readingFont(),
          color: p().text,
          writingDirection: "auto",
          textAlign: "auto",
          backgroundColor: p().page,
        }}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 14, height: 26, borderTopWidth: 1, borderColor: p().divider, backgroundColor: p().panel }}>
        <Text style={{ fontSize: 11.5, color: p().textMuted }}>{t("editor.counts", { words: formatNumber(stats().words), chars: formatNumber(stats().chars), lines: formatNumber(stats().lines) })}</Text>
      </View>
    </View>
  );
}

/** Source and preview, or the source alone. */
export function Workspace(props: { tab: Tab; tabNow: () => Tab }) {
  const p = palette;
  const split = () => props.tabNow().view === "split" && !compact();
  return (
    <View style={{ flex: 1, flexDirection: "row" }}>
      <SourcePane tab={props.tab} />
      {split() ? (
        <>
          <View style={{ width: 1, backgroundColor: p().divider }} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Each of={[props.tabNow().meta?.id ?? 0]} key={(id: number) => id}>
              {() => <Reader tab={props.tabNow()} />}
            </Each>
          </View>
        </>
      ) : null}
    </View>
  );
}

/** "Save changes to …?" before closing an edited document. */
export function CloseConfirm() {
  const p = palette;
  const key = () => closeConfirm();
  const tab = () => tabs().find((x) => x.key === key());
  return (
    <Dialog
      open={!!key()}
      animation="fade"
      onOpenChange={(e) => {
        if (!e.open) closeConfirm.set(null);
      }}
      backdropStyle={{ backgroundColor: p().overlay }}
      style={{
        width: 420,
        maxWidth: "92%",
        alignSelf: "center",
        marginVertical: "auto",
        borderRadius: 16,
        backgroundColor: p().page,
        borderWidth: 1,
        borderColor: p().border,
        padding: 22,
        gap: 14,
        boxShadow: [{ x: 0, y: 18, blur: 48, color: p().shadow }],
      }}
    >
      <Text role="header" style={{ fontSize: 17, fontWeight: "700", color: p().text, writingDirection: "auto" }}>
        {t("confirm.title", { name: tab()?.name ?? "" })}
      </Text>
      <Text style={{ fontSize: 14, color: p().textSoft, lineHeight: 21 }}>{t("confirm.text")}</Text>
      <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" }}>
        <Button kind="ghost" label={t("confirm.cancel")} onPress={() => closeConfirm.set(null)} />
        <Button kind="danger" label={t("confirm.dontSave")} onPress={() => key() && discardAndClose(key()!)} />
        <Button kind="primary" label={t("confirm.save")} onPress={() => key() && saveAndClose(key()!)} />
      </View>
    </Dialog>
  );
}

