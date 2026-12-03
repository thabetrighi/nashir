// A Mermaid diagram drawn natively: the Rust engine lays it out into a
// scene; shapes are drawn on a Canvas from SVG path data and labels are
// native Text views placed over it, so Arabic is shaped by the system's
// text engine, selectable, and read by screen readers.

import { Canvas, Clipboard, PanResponder, Path2D, Scroll, type ScrollRef, signal, Text, View } from "nsh";
import { Dialog } from "nsh/base";
import { IconButton } from "./controls";
import { t } from "./i18n";
import { exportDiagramSvg, layoutDiagram, type Scene } from "./native";
import { settings, toast } from "./state";
import { palette } from "./theme";

const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4];

// ------------------------------------------------------------- motion
// Connectors flow (marching dashes) while a diagram is hovered or in the
// full view. One shared ticker serves every diagram and runs only while
// someone is watching one.

const phase = signal(0);
let watchers = 0;
let ticker: ReturnType<typeof setInterval> | undefined;

function watch(on: boolean) {
  watchers = Math.max(0, watchers + (on ? 1 : -1));
  if (watchers > 0 && !ticker) {
    ticker = setInterval(() => phase.update((v) => (v + 1) % 1000), 50);
  } else if (watchers === 0 && ticker) {
    clearInterval(ticker);
    ticker = undefined;
  }
}

/** A line that is a connector (not a filled shape or a border). */
const isConnector = (shape: { fill?: string; stroke?: string; strokeWidth: number }) =>
  !shape.fill && !!shape.stroke && shape.strokeWidth > 0 && shape.strokeWidth <= 2.6;

function SceneView(props: { scene: Scene; zoom: number; flowing?: () => boolean }) {
  const p = palette;
  const color = (token: string | undefined) => (token ? (token.startsWith("#") ? token : (p().diagram[token] ?? p().diagram.text)) : undefined);
  const paths = props.scene.shapes.map((s) => ({ shape: s, path: new Path2D(s.d) }));
  return (
    <View style={{ width: props.scene.width * props.zoom, height: props.scene.height * props.zoom }}>
      <Canvas
        style={{ position: "absolute", left: 0, top: 0, width: props.scene.width * props.zoom, height: props.scene.height * props.zoom }}
        accessibilityElementsHidden
        draw={(cx) => {
          const z = props.zoom;
          cx.scale(z, z);
          cx.lineJoin = "round";
          cx.lineCap = "round";
          const flow = props.flowing?.() ?? false;
          const tick = flow ? phase() : 0;
          for (const { shape, path } of paths) {
            const fill = color(shape.fill);
            if (fill) {
              cx.fillStyle = fill;
              cx.fill(path);
            }
            const stroke = color(shape.stroke);
            if (stroke && shape.strokeWidth > 0) {
              cx.strokeStyle = stroke;
              cx.lineWidth = shape.strokeWidth;
              if (flow && isConnector(shape)) {
                cx.setLineDash([7, 5]);
                cx.lineDashOffset = -tick * 1.2;
              } else {
                cx.setLineDash(shape.dash ? [5, 4] : []);
                cx.lineDashOffset = 0;
              }
              cx.stroke(path);
            }
          }
        }}
      />
      {props.scene.labels.map((l) => (
        <View
          style={{
            position: "absolute",
            left: l.x * props.zoom,
            top: l.y * props.zoom,
            width: l.w * props.zoom,
            height: l.h * props.zoom,
            justifyContent: "center",
            borderRadius: 3,
            backgroundColor: l.bg ? color(l.bg) : undefined,
            direction: l.dir,
          }}
        >
          <Text
            style={{
              fontSize: l.size * props.zoom,
              lineHeight: l.size * 1.4 * props.zoom,
              fontWeight: String(l.weight) as "400",
              color: color(l.color),
              textAlign: l.align === "center" ? "center" : l.align,
              writingDirection: l.dir,
              userSelect: "text",
            }}
          >
            {l.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A diagram's zoom: fitted to the available space, or a fixed scale. */
function createZoom(scene: Scene, full: boolean) {
  const mode = signal<"fit" | number>(full || settings().diagramFit === "fit" ? "fit" : 1);
  const avail = signal({ w: 0, h: 0 });
  const fitZoom = () => {
    const { w, h } = avail();
    if (w <= 0) return 1;
    const byWidth = (w - (full ? 48 : 24)) / scene.width;
    const value = full ? Math.min(byWidth, (h - 48) / scene.height) : byWidth;
    return Math.min(full ? 3 : 1.25, Math.max(0.2, value));
  };
  const zoom = () => (mode() === "fit" ? fitZoom() : (mode() as number));
  const step = (dir: number) => {
    const now = zoom();
    const next = dir > 0 ? ZOOMS.find((z) => z > now + 0.001) : [...ZOOMS].reverse().find((z) => z < now - 0.001);
    if (next) mode.set(next);
  };
  const scale = (factor: number) => mode.set(Math.min(4, Math.max(0.2, zoom() * factor)));
  return { mode, avail, zoom, step, scale };
}

type ZoomState = ReturnType<typeof createZoom>;

function Toolbar(props: { state: ZoomState; source: string; kind: string; onExpand?: () => void }) {
  const p = palette;
  const z = props.state;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
      <IconButton icon="zoomOut" label={t("diagram.zoomOut")} size={16} onPress={() => z.step(-1)} />
      <View
        role="button"
        accessibilityLabel={t("diagram.actual")}
        onPress={() => z.mode.set(1)}
        style={{ minWidth: 46, height: 26, alignItems: "center", justifyContent: "center", borderRadius: 6, cursor: "pointer" }}
        hoverStyle={{ backgroundColor: p().hover }}
      >
        <Text style={{ fontSize: 12, color: p().textSoft, fontWeight: "600", direction: "ltr" }}>{`${Math.round(z.zoom() * 100)}%`}</Text>
      </View>
      <IconButton icon="zoomIn" label={t("diagram.zoomIn")} size={16} onPress={() => z.step(1)} />
      <IconButton icon="fit" label={t("diagram.fitWidth")} size={16} active={z.mode() === "fit"} onPress={() => z.mode.set("fit")} />
      <View style={{ width: 1, height: 18, backgroundColor: p().divider, marginHorizontal: 4 }} />
      <IconButton
        icon="copy"
        label={t("diagram.copySource")}
        size={16}
        onPress={async () => {
          await Clipboard.writeText(props.source);
          toast(t("action.copied"));
        }}
      />
      <IconButton
        icon="download"
        label={t("diagram.exportSvg")}
        size={16}
        onPress={async () => {
          try {
            if (await exportDiagramSvg(props.source, palette().dark, `${props.kind}-diagram`)) toast(t("diagram.exported"));
          } catch (e) {
            toast(String(e), "error");
          }
        }}
      />
      {props.onExpand ? <IconButton icon="expand" label={t("diagram.expand")} size={16} onPress={props.onExpand} /> : null}
    </View>
  );
}

/**
 * The scrolling surface of a diagram: Ctrl + wheel and pinch zoom, drag to
 * pan, and the available size reported for fitting.
 */
function Viewport(props: { scene: Scene; state: ZoomState; full: boolean }) {
  const z = props.state;
  const flowing = signal(false);
  const appear = signal(!settings().diagramMotion);
  if (!appear()) setTimeout(() => appear.set(true), 30);
  let hRef: ScrollRef | undefined;
  let vRef: ScrollRef | undefined;
  let at = { x: 0, y: 0 };
  let from = { x: 0, y: 0 };
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_e, g) => props.full && (Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4),
    onPanResponderGrant: () => {
      from = { ...at };
    },
    onPanResponderMove: (_e, g) => {
      hRef?.scrollTo({ x: Math.max(0, from.x - g.dx), animated: false });
      vRef?.scrollTo({ y: Math.max(0, from.y - g.dy), animated: false });
    },
  });
  const body = (
    <View
      style={{ opacity: appear() ? 1 : 0, transform: appear() ? "none" : "translateY(8px) scale(0.98)", transitionProperty: "opacity,transform", transitionDuration: 320 }}
      onMouseEnter={() => {
        if (settings().diagramMotion && !flowing()) {
          flowing.set(true);
          watch(true);
        }
      }}
      onMouseLeave={() => {
        if (flowing()) {
          flowing.set(false);
          watch(false);
        }
      }}
    >
      <SceneView scene={props.scene} zoom={z.zoom()} flowing={flowing} />
    </View>
  );
  return (
    <View
      style={{ flex: props.full ? 1 : undefined, direction: "ltr" }}
      onLayout={(e) => z.avail.set({ w: e.bounds.size.width, h: e.bounds.size.height })}
      onWheel={(e) => {
        if (e.modifiers.control || e.modifiers.platform) z.step(e.delta.y < 0 ? 1 : -1);
      }}
      onPinch={(e) => z.scale(1 + e.delta)}
      {...(props.full ? pan.panHandlers : {})}
    >
      {props.full ? (
        <Scroll ref={(n: ScrollRef) => (vRef = n)} onScroll={(e) => (at = { ...at, y: e.offset.y })} style={{ flex: 1 }}>
          <Scroll horizontal ref={(n: ScrollRef) => (hRef = n)} onScroll={(e) => (at = { ...at, x: e.offset.x })} contentStyle={{ padding: 24, flexGrow: 1, justifyContent: "center" }}>
            {body}
          </Scroll>
        </Scroll>
      ) : (
        <Scroll horizontal contentStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 12, paddingBottom: 12 }}>
          {body}
        </Scroll>
      )}
    </View>
  );
}

function Failure(props: { source: string; message: string }) {
  const p = palette;
  return (
    <View style={{ borderRadius: 10, borderWidth: 1, borderColor: p().border, backgroundColor: p().warningSoft, padding: 14, gap: 10, marginVertical: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <Text style={{ color: p().warningText, fontWeight: "600", fontSize: 14, flex: 1 }}>{props.message}</Text>
        <IconButton
          icon="copy"
          label={t("diagram.copySource")}
          size={16}
          onPress={async () => {
            await Clipboard.writeText(props.source);
            toast(t("action.copied"));
          }}
        />
      </View>
      <View style={{ direction: "ltr", backgroundColor: p().codeBg, borderRadius: 8, padding: 10 }}>
        <Text style={{ fontFamily: "Cascadia Mono", fontSize: 13, color: p().textSoft, writingDirection: "ltr", userSelect: "text" }}>{props.source}</Text>
      </View>
    </View>
  );
}

export function MermaidView(props: { source: string }) {
  const p = palette;
  const result = layoutDiagram(props.source);
  const expanded = signal(false);

  if (!result.ok) {
    const message =
      result.error === "unsupported"
        ? t("diagram.unsupported", { kind: result.detail })
        : result.error === "empty"
          ? t("diagram.empty")
          : result.error === "too_large"
            ? t("diagram.tooLarge")
            : t("diagram.internal");
    return <Failure source={props.source} message={message} />;
  }

  const scene = result.scene;
  const inline = createZoom(scene, false);
  const full = createZoom(scene, true);
  return (
    <View
      accessibilityLabel={t("diagram.label", { kind: scene.kind })}
      style={{ borderRadius: 12, borderWidth: 1, borderColor: p().border, backgroundColor: p().diagram.bg, marginVertical: 10, overflow: "hidden" }}
    >
      <View style={{ direction: "ltr", flexDirection: "row", justifyContent: "flex-end", paddingHorizontal: 6, paddingTop: 6 }}>
        <Toolbar state={inline} source={props.source} kind={scene.kind} onExpand={() => expanded.set(true)} />
      </View>
      <Viewport scene={scene} state={inline} full={false} />
      <Dialog
        open={expanded()}
        animation="fade"
        onOpenChange={(e) => expanded.set(e.open)}
        backdropStyle={{ backgroundColor: p().overlay }}
        style={{ flex: 1, margin: 0, borderRadius: 0, backgroundColor: p().diagram.bg, overflow: "hidden" }}
      >
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 8, borderBottomWidth: 1, borderColor: p().divider, flexWrap: "wrap" }}>
          <Text style={{ fontSize: 14, fontWeight: "600", color: p().text, paddingHorizontal: 8 }}>{scene.title ?? t("diagram.label", { kind: scene.kind })}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Toolbar state={full} source={props.source} kind={scene.kind} />
            <IconButton icon="close" label={t("action.close")} onPress={() => expanded.set(false)} />
          </View>
        </View>
        {expanded() ? <Viewport scene={scene} state={full} full /> : null}
        <Text style={{ fontSize: 11.5, color: p().textMuted, textAlign: "center", paddingVertical: 6 }}>{t("diagram.hint")}</Text>
      </Dialog>
    </View>
  );
}
