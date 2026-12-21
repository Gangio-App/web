import { For, Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** The part of the picture to keep, in the picture's own pixels */
export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

const MAX_ZOOM = 8;

/**
 * Drag to move, scroll or pinch to zoom. The frame is the shape of what gets
 * saved (3:1 banner or square avatar, shown round); the picture always covers it.
 */
export function ImageCropModal(props: {
  image: HTMLImageElement;
  banner: boolean;
  onCancel: () => void;
  onOriginal: () => void;
  onApply: (rect: CropRect) => void;
}) {
  const nw = props.image.naturalWidth;
  const nh = props.image.naturalHeight;

  // frame size on screen: fits the window, banners are 3:1, avatars square
  const [size, setSize] = createSignal(frameSize(props.banner));
  const W = () => size().w;
  const H = () => size().h;

  const base = createMemo(() => Math.max(W() / nw, H() / nh));
  const [zoom, setZoom] = createSignal(1);
  // top-left of the picture inside the frame
  const [pos, setPos] = createSignal({ x: (W() - nw * base()) / 2, y: (H() - nh * base()) / 2 });
  const [dragging, setDragging] = createSignal(false);

  const scale = () => base() * zoom();

  const clamp = (x: number, y: number, s = scale()) => ({
    x: Math.min(0, Math.max(W() - nw * s, x)),
    y: Math.min(0, Math.max(H() - nh * s, y)),
  });

  /** Zoom keeping the point (px, py) of the frame where it is */
  function zoomTo(next: number, px = W() / 2, py = H() / 2) {
    const z = Math.min(MAX_ZOOM, Math.max(1, next));
    const s0 = scale();
    const s1 = base() * z;
    const { x, y } = pos();
    setZoom(z);
    setPos(clamp(px - ((px - x) * s1) / s0, py - ((py - y) * s1) / s0, s1));
  }

  function reset() {
    setZoom(1);
    setPos({ x: (W() - nw * base()) / 2, y: (H() - nh * base()) / 2 });
  }

  function apply() {
    const s = scale();
    const { x, y } = pos();
    props.onApply({ sx: -x / s, sy: -y / s, sw: W() / s, sh: H() / s });
  }

  // ---- pointers: one finger/mouse drags, two pinch ----
  let frame!: HTMLDivElement;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinch: { dist: number; zoom: number } | undefined;

  const local = (e: { clientX: number; clientY: number }) => {
    const r = frame.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  function down(e: PointerEvent) {
    frame.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setDragging(true);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: zoom() };
    }
  }

  function move(e: PointerEvent) {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const now = { x: e.clientX, y: e.clientY };
    pointers.set(e.pointerId, now);
    if (pointers.size >= 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mid = local({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      zoomTo(pinch.zoom * (dist / pinch.dist), mid.x, mid.y);
    } else {
      const { x, y } = pos();
      setPos(clamp(x + now.x - last.x, y + now.y - last.y));
    }
  }

  function up(e: PointerEvent) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = undefined;
    if (!pointers.size) setDragging(false);
  }

  onMount(() => {
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      zoomTo(zoom() * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), p.x, p.y);
    };
    frame.addEventListener("wheel", wheel, { passive: false });

    const key = (e: KeyboardEvent) => {
      const step = e.shiftKey ? 24 : 8;
      const { x, y } = pos();
      if (e.key === "Escape") props.onCancel();
      else if (e.key === "Enter") apply();
      else if (e.key === "ArrowLeft") setPos(clamp(x + step, y));
      else if (e.key === "ArrowRight") setPos(clamp(x - step, y));
      else if (e.key === "ArrowUp") setPos(clamp(x, y + step));
      else if (e.key === "ArrowDown") setPos(clamp(x, y - step));
      else if (e.key === "+" || e.key === "=") zoomTo(zoom() * 1.15);
      else if (e.key === "-") zoomTo(zoom() / 1.15);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", key, true);

    const resize = () => {
      // keep what is framed when the window changes size
      const before = { w: W(), z: zoom(), c: { x: (W() / 2 - pos().x) / scale(), y: (H() / 2 - pos().y) / scale() } };
      setSize(frameSize(props.banner));
      if (before.w !== W()) {
        const s = scale();
        setPos(clamp(W() / 2 - before.c.x * s, H() / 2 - before.c.y * s, s));
      }
    };
    window.addEventListener("resize", resize);

    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    onCleanup(() => {
      frame.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("resize", resize);
      document.body.style.overflow = prev;
    });
  });

  return (
    <Portal>
      <Backdrop onPointerDown={(e) => e.target === e.currentTarget && props.onCancel()}>
        <Dialog role="dialog" aria-modal="true">
          <header>
            <h2>
              <Show when={props.banner} fallback={<Trans>Adjust your avatar</Trans>}>
                <Trans>Adjust your banner</Trans>
              </Show>
            </h2>
            <p>
              <Trans>Drag to move. Scroll or pinch to zoom.</Trans>
            </p>
          </header>

          <Frame
            ref={frame}
            data-dragging={dragging() ? "" : undefined}
            style={{ width: `${W()}px`, height: `${H()}px` }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onDblClick={(e) => {
              const p = local(e);
              if (zoom() > 1.01) reset();
              else zoomTo(2.2, p.x, p.y);
            }}
          >
            <img
              src={props.image.src}
              alt=""
              draggable={false}
              style={{
                width: `${nw * scale()}px`,
                height: `${nh * scale()}px`,
                transform: `translate(${pos().x}px, ${pos().y}px)`,
              }}
            />
            <Show when={!props.banner}>
              <div class="ring" />
            </Show>
            <div class="grid">
              <For each={[1, 2]}>{(i) => <i class="v" style={{ left: `${(i * 100) / 3}%` }} />}</For>
              <For each={[1, 2]}>{(i) => <i class="h" style={{ top: `${(i * 100) / 3}%` }} />}</For>
            </div>
          </Frame>

          <Zoom>
            <button type="button" aria-label="Zoom out" onClick={() => zoomTo(zoom() / 1.25)} disabled={zoom() <= 1}>
              <Symbol size={20}>remove</Symbol>
            </button>
            <input
              type="range"
              min="1"
              max={MAX_ZOOM}
              step="0.01"
              value={zoom()}
              onInput={(e) => zoomTo(e.currentTarget.valueAsNumber)}
              aria-label="Zoom"
            />
            <button type="button" aria-label="Zoom in" onClick={() => zoomTo(zoom() * 1.25)} disabled={zoom() >= MAX_ZOOM}>
              <Symbol size={20}>add</Symbol>
            </button>
            <button type="button" class="reset" onClick={reset}>
              <Trans>Reset</Trans>
            </button>
          </Zoom>

          <Actions>
            <button type="button" onClick={props.onCancel}>
              <Trans>Cancel</Trans>
            </button>
            <button type="button" onClick={props.onOriginal}>
              <Trans>Use original</Trans>
            </button>
            <button type="button" data-primary="" onClick={apply}>
              <Trans>Apply crop</Trans>
            </button>
          </Actions>
        </Dialog>
      </Backdrop>
    </Portal>
  );
}

function frameSize(banner: boolean) {
  const maxW = Math.min(banner ? 660 : 360, window.innerWidth - 72);
  const maxH = window.innerHeight - 330;
  let w = maxW;
  let h = banner ? w / 3 : w;
  if (h > maxH) {
    h = Math.max(120, maxH);
    w = banner ? h * 3 : h;
  }
  return { w: Math.round(w), h: Math.round(h) };
}

const Backdrop = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 10000,
    display: "grid",
    placeItems: "center",
    padding: "16px",
    background: "rgba(0,0,0,.66)",
    backdropFilter: "blur(4px)",
  },
});

const Dialog = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "16px",
    maxWidth: "100%",
    padding: "22px",
    borderRadius: "20px",
    background: "var(--md-sys-color-surface-container)",
    color: "var(--md-sys-color-on-surface)",
    boxShadow: "0 24px 64px rgba(0,0,0,.5)",
    "& header": { alignSelf: "stretch", display: "grid", gap: "4px" },
    "& h2": { margin: 0, fontSize: "18px", fontWeight: 800 },
    "& p": { margin: 0, fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Frame = styled("div", {
  base: {
    position: "relative",
    overflow: "hidden",
    borderRadius: "12px",
    background: "#000",
    cursor: "grab",
    touchAction: "none",
    userSelect: "none",
    boxShadow: "0 0 0 2px color-mix(in srgb, var(--md-sys-color-primary) 70%, transparent)",
    "&[data-dragging]": { cursor: "grabbing" },
    "& img": { position: "absolute", left: 0, top: 0, maxWidth: "none", pointerEvents: "none", willChange: "transform" },
    // dims everything outside the circle an avatar will be shown in
    "& .ring": {
      position: "absolute",
      inset: 0,
      borderRadius: "50%",
      boxShadow: "0 0 0 999px rgba(0,0,0,.58), inset 0 0 0 2px rgba(255,255,255,.7)",
      pointerEvents: "none",
    },
    "& .grid": { position: "absolute", inset: 0, pointerEvents: "none", opacity: 0, transition: "opacity .15s" },
    "&[data-dragging] .grid": { opacity: 1 },
    "& .grid i": { position: "absolute", background: "rgba(255,255,255,.35)" },
    "& .grid .v": { top: 0, bottom: 0, width: "1px" },
    "& .grid .h": { left: 0, right: 0, height: "1px" },
  },
});

const Zoom = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    alignSelf: "stretch",
    "& input": { flex: 1, minWidth: 0, accentColor: "var(--md-sys-color-primary)" },
    "& button": {
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      borderRadius: "10px",
      cursor: "pointer",
      background: "var(--md-sys-color-surface-container-highest)",
      color: "inherit",
    },
    "& button:disabled": { opacity: 0.4, cursor: "default" },
    "& .reset": { width: "auto", padding: "0 12px", fontSize: "13px", fontWeight: 600 },
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: "8px",
    alignSelf: "stretch",
    "& button": {
      padding: "10px 16px",
      borderRadius: "10px",
      fontWeight: 600,
      cursor: "pointer",
      background: "var(--md-sys-color-surface-container-highest)",
      color: "inherit",
    },
    "& button[data-primary]": { background: "var(--md-sys-color-primary)", color: "var(--md-sys-color-on-primary)" },
  },
});
