// Editing: the document bar (view, save), a formatting toolbar and the
// Markdown source, shown beside a live preview or alone.

import { Scroll, signal, Text, View } from "nsh";
import { Dialog, Input } from "nsh/base";
import { Button, Segmented } from "./controls";
import { CODE_BLOCK, DIAGRAM, type Edit, heading, insertBlock, link, linePrefix, ordered, TABLE, wrap } from "./format";
import { Icon, type IconName } from "./Icon";
import { t } from "./i18n";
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

/** The bar above an editable document: how it shows, and saving. */
export function DocBar(props: { tab: Tab }) {
  const p = palette;
  const tab = () => tabs().find((x) => x.key === props.tab.key) ?? props.tab;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingHorizontal: phone() ? 8 : 16,
        paddingVertical: 6,
        borderBottomWidth: 1,
        borderColor: p().divider,
        backgroundColor: p().chrome,
        flexWrap: "wrap",
      }}
    >
      <Segmented<DocView>
        label={t("view.label")}
        value={tab().view}
        onChange={(v) => setView(tab().key, v)}
        options={[
          { value: "read", label: t("view.read") },
          ...(compact() ? [] : [{ value: "split" as const, label: t("view.split") }]),
          { value: "edit", label: t("view.edit") },
        ]}
      />
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minWidth: 80 }}>
        {tab().dirty ? (
          <>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p().warningText }} />
            <Text style={{ fontSize: 12.5, color: p().textMuted, numberOfLines: 1 }}>{t("doc.unsaved")}</Text>
          </>
        ) : null}
      </View>
      {tab().dirty && !tab().untitled ? <Button compact kind="ghost" label={t("action.discardChanges")} onPress={() => discardChanges(tab().key)} /> : null}
      <Button compact kind={tab().dirty ? "primary" : "secondary"} icon="download" label={t("action.save")} hint={phone() ? undefined : "Ctrl+S"} onPress={() => saveTab(tab().key)} />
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
  { id: "bold", label: "fmt.bold", glyph: "B", apply: (x, s) => wrap(x, s, "**", "**", t("fmt.text")) },
  { id: "italic", label: "fmt.italic", glyph: "I", apply: (x, s) => wrap(x, s, "*", "*", t("fmt.text")) },
  { id: "strike", label: "fmt.strike", glyph: "S", apply: (x, s) => wrap(x, s, "~~", "~~", t("fmt.text")) },
  "|",
  { id: "heading", label: "fmt.heading", glyph: "H", apply: heading },
  { id: "quote", label: "fmt.quote", glyph: "”", apply: (x, s) => linePrefix(x, s, "> ") },
  { id: "list", label: "fmt.list", icon: "list", apply: (x, s) => linePrefix(x, s, "- ") },
  { id: "ordered", label: "fmt.ordered", glyph: "1.", apply: ordered },
  { id: "task", label: "fmt.task", glyph: "☑", apply: (x, s) => linePrefix(x, s, "- [ ] ") },
  "|",
  { id: "code", label: "fmt.code", glyph: "<>", apply: (x, s) => wrap(x, s, "`", "`", "code") },
  { id: "codeBlock", label: "fmt.codeBlock", glyph: "{ }", apply: (x, s) => insertBlock(x, s, CODE_BLOCK, [4, 4]) },
  { id: "link", label: "fmt.link", glyph: "🔗", apply: (x, s) => link(x, s, t("fmt.linkText")) },
  { id: "image", label: "fmt.image", icon: "image", apply: (x, s) => link(x, s, t("fmt.imageAlt"), true) },
  { id: "table", label: "fmt.table", glyph: "▦", apply: (x, s) => insertBlock(x, s, TABLE, [2, 3]) },
  { id: "diagram", label: "fmt.diagram", icon: "diagram", apply: (x, s) => insertBlock(x, s, DIAGRAM) },
  { id: "rule", label: "fmt.rule", glyph: "—", apply: (x, s) => insertBlock(x, s, "---") },
];

function ToolButton(props: { tool: Tool; onApply: (tool: Tool) => void }) {
  const p = palette;
  const tool = props.tool;
  return (
    <View
      role="button"
      accessibilityLabel={t(tool.label)}
      onPress={() => props.onApply(tool)}
      style={{ minWidth: 32, height: 32, paddingHorizontal: 6, borderRadius: 8, alignItems: "center", justifyContent: "center", cursor: "pointer" }}
      hoverStyle={{ backgroundColor: p().hover }}
      activeStyle={{ backgroundColor: p().pressed }}
    >
      {tool.icon ? (
        <Icon name={tool.icon} size={17} color={p().textSoft} />
      ) : (
        <Text
          style={{
            fontSize: 14,
            fontWeight: tool.id === "bold" || tool.id === "heading" ? "800" : "600",
            fontStyle: tool.id === "italic" ? "italic" : "normal",
            textDecorationLine: tool.id === "strike" ? "line-through" : "none",
            color: p().textSoft,
            direction: "ltr",
          }}
        >
          {tool.glyph}
        </Text>
      )}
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

  const apply = (tool: Tool) => {
    const done = tool.apply(text(), sel);
    text.set(done.text);
    editText(key, done.text);
    sel = { start: done.start, end: done.end };
    range.set({ start: done.start, end: done.end });
  };

  return (
    <View style={{ flex: 1, minWidth: 0, backgroundColor: p().page }}>
      <Scroll horizontal scrollbar={false} style={{ flexGrow: 0, borderBottomWidth: 1, borderColor: p().divider }} contentStyle={{ flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 8, paddingVertical: 4, direction: "ltr" }}>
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
          padding: phone() ? 14 : 24,
          fontSize: Math.max(14, settings().fontSize - 1),
          lineHeight: Math.round(Math.max(14, settings().fontSize - 1) * settings().lineHeight),
          fontFamily: readingFont(),
          color: p().text,
          writingDirection: "auto",
          textAlign: "auto",
          backgroundColor: p().page,
        }}
      />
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

