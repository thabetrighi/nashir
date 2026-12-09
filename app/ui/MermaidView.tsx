// A Mermaid diagram drawn natively: the Rust engine lays it out into a
// scene; shapes are drawn on a Canvas from SVG path data and labels are
// native Text views placed over it, so Arabic is shaped by the system's
// text engine, selectable, and read by screen readers.

import { Canvas, Clipboard, PanResponder, Path2D, signal, Text, View } from "nsh";
import { Dialog } from "nsh/base";
import { Button, IconButton } from "./controls";
import { t } from "./i18n";
import { exportDiagramSvg, layoutDiagram, type Scene } from "./native";
import { settings, toast } from "./state";
import { palette } from "./theme";

const ZOOMS = [0.25, 0.33, 0.5, 0.67, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4];


function SceneView(props: { scene: Scene; zoom: number }) {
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
              cx.setLineDash(shape.dash ? [5, 4] : []);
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

/** A diagram's zoom and position: fitted to the available space or a fixed scale; centered until dragged. */
function createZoom(scene: Scene, full: boolean) {
  const mode = signal<"fit" | number>(full || settings().diagramFit === "fit" ? "fit" : 1);
  const avail = signal({ w: 0, h: 0 });
  /** Where the diagram's corner is, once the person has moved it; null keeps it centered. */
  const off = signal<{ x: number; y: number } | null>(null);
  const fitZoom = () => {
    const { w, h } = avail();
    if (w <= 0) return 1;
    const byWidth = (w - (full ? 48 : 24)) / scene.width;
    const value = full ? Math.min(byWidth, (h - 48) / scene.height) : byWidth;
    return Math.min(full ? 3 : 1.25, Math.max(0.2, value));
  };
  const zoom = () => (mode() === "fit" ? fitZoom() : (mode() as number));
  const setMode = (next: "fit" | number) => {
    off.set(null);
    mode.set(next);
  };
  const step = (dir: number) => {
    const now = zoom();
    const next = dir > 0 ? ZOOMS.find((z) => z > now + 0.001) : [...ZOOMS].reverse().find((z) => z < now - 0.001);
    if (next) setMode(next);
  };
  const scale = (factor: number) => setMode(Math.min(4, Math.max(0.2, zoom() * factor)));
  return { mode, setMode, avail, off, zoom, step, scale };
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
        onPress={() => z.setMode(1)}
        style={{ minWidth: 46, height: 26, alignItems: "center", justifyContent: "center", borderRadius: 6, cursor: "pointer" }}
        hoverStyle={{ backgroundColor: p().hover }}
      >
        <Text style={{ fontSize: 12, color: p().textSoft, fontWeight: "600", direction: "ltr" }}>{`${Math.round(z.zoom() * 100)}%`}</Text>
      </View>
      <IconButton icon="zoomIn" label={t("diagram.zoomIn")} size={16} onPress={() => z.step(1)} />
      <IconButton icon="fit" label={t("diagram.fitWidth")} size={16} active={z.mode() === "fit"} onPress={() => z.setMode("fit")} />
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
 * The surface a diagram sits on. Dragging moves the diagram (always, without
 * needing a tool or a zoom); Ctrl + wheel and pinch zoom; in the full view the
 * wheel moves it too. The diagram is placed by its own offset, so it works
 * the same whatever the size, and the surface is as tall as the diagram
 * (up to a limit), so nothing is cut off.
 */
function Viewport(props: { scene: Scene; state: ZoomState; full: boolean }) {
  const z = props.state;
  const pad = props.full ? 24 : 12;
  const content = () => ({ w: props.scene.width * z.zoom(), h: props.scene.height * z.zoom() });
  const height = () => (props.full ? undefined : Math.min(560, Math.max(140, content().h + pad * 2)));
  const place = () => {
    const { w, h } = z.avail();
    const c = content();
    const o = z.off();
    const keep = 80;
    const x = o ? o.x : c.w + pad * 2 <= w ? (w - c.w) / 2 : pad;
    const y = o ? o.y : c.h + pad * 2 <= (height() ?? h) ? ((height() ?? h) - c.h) / 2 : pad;
    return {
      x: w > 0 ? Math.min(w - keep, Math.max(keep - c.w, x)) : x,
      y: (height() ?? h) > 0 ? Math.min((height() ?? h) - keep, Math.max(keep - c.h, y)) : y,
    };
  };
  let from = { x: 0, y: 0 };
  const pan = PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      from = place();
    },
    onPanResponderMove: (_e, g) => z.off.set({ x: from.x + g.dx, y: from.y + g.dy }),
  });
  return (
    <View
      style={{ flex: props.full ? 1 : undefined, height: height(), overflow: "hidden", direction: "ltr", cursor: "grab" }}
      onLayout={(e) => z.avail.set({ w: e.bounds.size.width, h: e.bounds.size.height })}
      onWheel={(e) => {
        if (e.modifiers.control || e.modifiers.platform) {
          z.step(e.delta.y < 0 ? 1 : -1);
        } else if (props.full) {
          const at = place();
          z.off.set({ x: at.x, y: at.y - Math.sign(e.delta.y) * 70 });
        }
      }}
      onPinch={(e) => z.scale(1 + e.delta)}
      {...pan.panHandlers}
    >
      <View style={{ position: "absolute", left: place().x, top: place().y }}>
        <SceneView scene={props.scene} zoom={z.zoom()} />
      </View>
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
        style={{
          width: 1400,
          maxWidth: "94%",
          height: "86%",
          alignSelf: "center",
          marginVertical: "auto",
          borderRadius: 14,
          backgroundColor: p().diagram.bg,
          borderWidth: 1,
          borderColor: p().border,
          overflow: "hidden",
          boxShadow: [{ x: 0, y: 18, blur: 48, color: p().shadow }],
        }}
      >
        <View style={{ direction: "ltr", flexDirection: "row", alignItems: "center", gap: 8, padding: 8, borderBottomWidth: 1, borderColor: p().divider, flexWrap: "wrap", backgroundColor: p().chrome }}>
          <Button compact kind="primary" icon="close" label={t("diagram.close")} hint="Esc" onPress={() => expanded.set(false)} />
          <Text style={{ flex: 1, minWidth: 60, fontSize: 14, fontWeight: "600", color: p().text, paddingHorizontal: 8, numberOfLines: 1 }}>
            {scene.title ?? t("diagram.label", { kind: scene.kind })}
          </Text>
          <Toolbar state={full} source={props.source} kind={scene.kind} />
        </View>
        {expanded() ? <Viewport scene={scene} state={full} full /> : null}
        <Text style={{ fontSize: 11.5, color: p().textMuted, textAlign: "center", paddingVertical: 6 }}>{t("diagram.hint")}</Text>
      </Dialog>
    </View>
  );
}
