import { For, Match, Show, Switch, createEffect, createMemo, createSignal, on, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";
import { Motion, Presence } from "solid-motionone";

import { useLingui } from "@lingui-solid/solid/macro";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { PictureContextMenu } from "@revolt/app/menus/PictureContextMenu";
import { previewAt } from "@revolt/common/lib/previewAt";
import { Dialog, DialogProps } from "@revolt/ui";
import { type Picture, samePicture } from "@revolt/ui/components/features/messaging/elements/pictures";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { floatingElements } from "@revolt/ui/directives";

import { Modals } from "../types";

const MAX = 8;
/** How far a click on the picture zooms in */
const CLOSE_UP = 2.5;
const FIT = { s: 1, x: 0, y: 0 };

/** Address of the full picture */
const full = (p: Picture) => p.file?.originalUrl ?? p.embed?.proxiedURL ?? p.gif?.url;
/** A small version: already loaded in the chat, so it shows at once */
const small = (p: Picture) => (p.file ? previewAt(p.file.createFileURL(), 512) : p.embed?.proxiedURL);
const sizeOf = (p: Picture) => {
  const m = (p.file?.metadata ?? p.embed ?? p.gif) as { width?: number; height?: number } | undefined;
  return m?.width && m.height ? { w: m.width, h: m.height } : undefined;
};

/**
 * Pictures of a message over the whole screen. Arrow keys, the side buttons,
 * the small pictures or a swipe go to the next one; the wheel, a click or a
 * pinch zooms to where you point, and dragging moves a zoomed picture.
 */
export function ImageViewerModal(props: DialogProps & Modals & { type: "image_viewer" }) {
  const { t } = useLingui();
  const opened: Picture = { file: props.file, embed: props.embed, gif: props.gif };
  // paging never uncovers someone's spoiler: only the one that was opened is here
  const all = (props.pictures ?? []).filter((p) => !p.file?.isSpoiler || samePicture(p, opened));
  const pictures = all.some((p) => samePicture(p, opened)) ? all : [opened];
  const many = pictures.length > 1;

  const [at, setAt] = createSignal(Math.max(0, pictures.findIndex((p) => samePicture(p, opened))));
  const current = createMemo(() => pictures[at()]);
  const [view, setView] = createSignal(FIT);
  const [held, setHeld] = createSignal(false);
  /** How far a finger has pulled an unzoomed picture */
  const [pull, setPull] = createSignal({ x: 0, y: 0 });
  const [glide, setGlide] = createSignal(false);

  let stage!: HTMLDivElement;
  let frame: HTMLElement | undefined;
  let direction = 0;

  /** Closes the right click menu; true if there was one */
  function closeMenu() {
    const menus = floatingElements().filter((x) => x.show()?.contextMenu);
    menus.forEach((x) => x.hide());
    return menus.length > 0;
  }

  function go(by: number) {
    if (many) show((at() + by + pictures.length) % pictures.length, by);
  }
  function show(index: number, by = index - at()) {
    if (index === at()) return;
    closeMenu();
    direction = Math.sign(by);
    setPull({ x: 0, y: 0 });
    setView(FIT);
    setAt(index);
  }

  /** Middle of the unzoomed picture on the screen */
  const middle = () => {
    const box = stage.getBoundingClientRect();
    return frame
      ? { x: box.left + frame.offsetLeft + frame.offsetWidth / 2, y: box.top + frame.offsetTop + frame.offsetHeight / 2 }
      : { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  };

  /** Keep a zoomed picture on the screen; one that fits stays in the middle */
  function hold(v: typeof FIT) {
    if (v.s <= 1.001 || !frame) return FIT;
    const x = Math.max(0, (frame.offsetWidth * v.s - stage.clientWidth) / 2 + 40);
    const y = Math.max(0, (frame.offsetHeight * v.s - stage.clientHeight) / 2 + 90);
    return { s: v.s, x: Math.min(x, Math.max(-x, v.x)), y: Math.min(y, Math.max(-y, v.y)) };
  }

  /** Zoom so that what is under this point stays under it */
  function zoomTo(scale: number, point?: { x: number; y: number }, smooth = true) {
    const v = view();
    const s = Math.min(MAX, Math.max(1, scale));
    const m = middle();
    const p = point ? { x: point.x - m.x, y: point.y - m.y } : { x: 0, y: 0 };
    const k = s / v.s;
    setGlide(smooth);
    setView(hold({ s, x: p.x - (p.x - v.x) * k, y: p.y - (p.y - v.y) * k }));
  }

  function wheel(e: WheelEvent) {
    e.preventDefault();
    const lines = e.deltaMode === 1 ? 33 : 1;
    // a trackpad pinch arrives as small wheel steps with ctrl
    zoomTo(view().s * Math.exp(-e.deltaY * lines * (e.ctrlKey ? 0.01 : 0.0022)), { x: e.clientX, y: e.clientY }, Math.abs(e.deltaY * lines) > 40);
  }

  const fingers = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0, on: false, moved: false };
  let pinch: { gap: number; s: number } | undefined;
  let tapped = 0;

  const spread = () => {
    const [a, b] = [...fingers.values()];
    return { gap: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };

  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    // a click next to the menu only closes the menu
    if (closeMenu()) return;
    const inside = !!frame?.contains(e.target as Node);
    stage.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setGlide(false);
    if (fingers.size === 2) {
      pinch = { gap: spread().gap, s: view().s };
      start.moved = true;
      setPull({ x: 0, y: 0 });
    } else if (fingers.size === 1) {
      start = { x: e.clientX, y: e.clientY, on: inside, moved: false };
      setHeld(true);
    }
  }

  function move(e: PointerEvent) {
    const last = fingers.get(e.pointerId);
    if (!last) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && fingers.size === 2) {
      const now = spread();
      return zoomTo((pinch.s * now.gap) / pinch.gap, now, false);
    }
    if (!start.moved && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 5) return;
    start.moved = true;
    if (view().s > 1) {
      const v = view();
      setView(hold({ s: v.s, x: v.x + e.clientX - last.x, y: v.y + e.clientY - last.y }));
    } else if (e.pointerType === "touch" && !pinch) setPull({ x: many ? e.clientX - start.x : 0, y: Math.max(0, e.clientY - start.y) });
  }

  function up(e: PointerEvent) {
    if (!fingers.delete(e.pointerId)) return;
    if (fingers.size) return;
    setHeld(false);
    setGlide(true);
    const wasPinch = !!pinch;
    pinch = undefined;
    const p = pull();
    setPull({ x: 0, y: 0 });
    if (wasPinch || e.type === "pointercancel") return;
    if (start.moved) {
      if (Math.abs(p.x) > 60 && Math.abs(p.x) > p.y) go(p.x < 0 ? 1 : -1);
      else if (p.y > 110) props.onClose();
      return;
    }
    if (!start.on) return props.onClose();
    // one click with a mouse, two taps with a finger
    if (e.pointerType === "touch") {
      const twice = e.timeStamp - tapped < 320;
      tapped = twice ? 0 : e.timeStamp;
      if (!twice) return;
    }
    zoomTo(view().s > 1 ? 1 : CLOSE_UP, { x: e.clientX, y: e.clientY });
  }

  function key(e: KeyboardEvent) {
    if (!props.show || e.altKey) return;
    // leave the browser's own zoom shortcuts alone
    if (e.ctrlKey || e.metaKey) return;
    switch (e.key) {
      case "ArrowLeft":
        go(-1);
        break;
      case "ArrowRight":
        go(1);
        break;
      case "+":
      case "=":
        zoomTo(view().s * 1.5);
        break;
      case "-":
        zoomTo(view().s / 1.5);
        break;
      case "0":
        zoomTo(1);
        break;
      case "Escape":
        if (!closeMenu()) props.onClose();
        break;
      default:
        return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  onMount(() => {
    // the message box would otherwise keep the arrow keys
    const before = document.activeElement as HTMLElement | null;
    before?.blur?.();
    window.addEventListener("keydown", key, true);
    onCleanup(() => {
      window.removeEventListener("keydown", key, true);
      // unless a dialog opened from the menu is being typed in
      if (before?.isConnected && !document.activeElement?.matches("input, textarea, [contenteditable]")) before.focus?.({ preventScroll: true });
    });
  });

  // the pictures next to this one, so going on is instant
  createEffect(() => {
    if (!many) return;
    for (const by of [1, -1]) {
      const p = pictures[(at() + by + pictures.length) % pictures.length];
      if (p.gif) continue;
      const src = full(p);
      if (src) new window.Image().src = src;
    }
  });

  const tip = (content: string, placement: "bottom" | "left" | "right" = "bottom") => ({ tooltip: { placement, content } });
  const percent = () => `${Math.round(view().s * 100)}%`;
  const link = () => current().embed?.url ?? current().gif?.url;

  const box = (p: Picture) => {
    const size = sizeOf(p);
    // the exact size is known before the picture is here, so nothing jumps
    return size
      ? { width: `min(${size.w}px, 100cqw, calc(100cqh * ${size.w / size.h}))`, "aspect-ratio": `${size.w} / ${size.h}` }
      : { "max-width": "100cqw", "max-height": "100cqh" };
  };
  const placed = () => {
    const v = view();
    const p = pull();
    return {
      transform: `translate(${v.x + p.x}px, ${v.y + p.y}px) scale(${v.s})`,
      transition: glide() ? "transform 0.18s cubic-bezier(.23,1,.32,1)" : "none",
      cursor: view().s > 1 ? (held() ? "grabbing" : "grab") : "zoom-in",
    };
  };
  return (
    <Portal mount={document.getElementById("floating")!}>
      <Dialog.Scrim dark padding={false} overflow={false} show={props.show} onClick={props.onClose}>
        <Presence>
          <Show when={props?.show}>
            <Motion.div
              class={css({ position: "relative", minHeight: 0, width: "100%", height: "100%", overflow: "hidden", backdropFilter: "blur(5px)" })}
              onClick={(e: MouseEvent) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.18, easing: [0.17, 0.67, 0.58, 0.98] }}
            >
              <Stage
                ref={(el: HTMLDivElement) => {
                  stage = el;
                  el.addEventListener("wheel", wheel, { passive: false });
                }}
                data-many={many ? "" : undefined}
                onPointerDown={down}
                onPointerMove={move}
                onPointerUp={up}
                onPointerCancel={up}
              >
                <div class="room">
                  <Show when={current()} keyed>
                    {(p) => (
                      <div
                        class="frame"
                        ref={(el) => (frame = el)}
                        use:floating={{
                          contextMenu: () => (
                            <PictureContextMenu picture={p} message={props.message} zoomed={view().s > 1} onZoom={() => zoomTo(view().s > 1 ? 1 : CLOSE_UP)} onClose={props.onClose} />
                          ),
                        }}
                        data-slide={direction ? "" : undefined}
                        style={{ ...box(p), "--from": `${direction * 36}px` }}
                      >
                        <Switch>
                          <Match when={p.gif}>
                            <video class="picture" loop muted autoplay playsinline src={p.gif!.url} style={placed()} />
                          </Match>
                          <Match when={true}>
                            <img
                              class="picture"
                              draggable={false}
                              alt={p.file?.filename ?? ""}
                              src={full(p)}
                              style={{ ...placed(), "background-image": sizeOf(p) && small(p) ? `url("${small(p)}")` : undefined }}
                              // once it is here, a see-through picture shouldn't have the small one behind it
                              onLoad={(e) => (e.currentTarget.style.backgroundImage = "none")}
                            />
                          </Match>
                        </Switch>
                      </div>
                    )}
                  </Show>
                </div>
              </Stage>

              <Hud>
                <Show when={current().file || many} fallback={<div />}>
                  <Pill class="info">
                    <Show when={many}>
                      <span class="count" aria-live="polite">
                        {at() + 1}/{pictures.length}
                      </span>
                    </Show>
                    <Show when={current().file}>
                      {(file) => (
                        <div class="text">
                          <span class="name">{file().filename}</span>
                          <span class="size">{file().humanReadableSize}</span>
                        </div>
                      )}
                    </Show>
                  </Pill>
                </Show>
                <Pill>
                  <button type="button" class="zoom" aria-label={t`Zoom out`} disabled={view().s <= 1} use:floating={tip(t`Zoom out`)} onClick={() => zoomTo(view().s / 1.5)}>
                    <Symbol size={20}>zoom_out</Symbol>
                  </button>
                  <button type="button" class="percent" aria-label={t`Fit to screen`} use:floating={tip(t`Fit to screen`)} onClick={() => zoomTo(1)}>
                    {percent()}
                  </button>
                  <button type="button" class="zoom" aria-label={t`Zoom in`} disabled={view().s >= MAX} use:floating={tip(t`Zoom in`)} onClick={() => zoomTo(view().s * 1.5)}>
                    <Symbol size={20}>zoom_in</Symbol>
                  </button>
                  <span class="sep" />
                  <Show when={current().file}>
                    {(file) => (
                      <a target="_blank" aria-label={t`Download`} use:floating={tip(t`Download`)} href={file().originalUrl} download={file().filename}>
                        <Symbol size={20}>download</Symbol>
                      </a>
                    )}
                  </Show>
                  <Show when={link()}>
                    <a target="_blank" rel="noreferrer" aria-label={t`Open in browser`} use:floating={tip(t`Open in browser`)} href={link()}>
                      <Symbol size={20}>open_in_new</Symbol>
                    </a>
                  </Show>
                  <button type="button" aria-label={t`Close`} use:floating={tip(t`Close`)} onClick={() => props.onClose()}>
                    <Symbol size={20}>close</Symbol>
                  </button>
                </Pill>
              </Hud>

              <Show when={many}>
                <button type="button" class={side} data-side="left" aria-label={t`Previous`} use:floating={tip(t`Previous`, "right")} onClick={() => go(-1)}>
                  <Symbol size={28}>chevron_left</Symbol>
                </button>
                <button type="button" class={side} data-side="right" aria-label={t`Next`} use:floating={tip(t`Next`, "left")} onClick={() => go(1)}>
                  <Symbol size={28}>chevron_right</Symbol>
                </button>
                <Strip>
                  <For each={pictures}>
                    {(p, i) => (
                      <button
                        type="button"
                        ref={(el) =>
                          createEffect(
                            on(at, (now) => now === i() && queueMicrotask(() => el.scrollIntoView({ block: "nearest", inline: "center" }))),
                          )
                        }
                        aria-label={`${i() + 1}/${pictures.length}`}
                        aria-current={i() === at() ? "true" : undefined}
                        onClick={() => show(i())}
                      >
                        <Show when={p.gif} fallback={<img src={small(p)} alt="" draggable={false} />}>
                          <video src={p.gif!.url} muted preload="metadata" />
                        </Show>
                      </button>
                    )}
                  </For>
                </Strip>
              </Show>
            </Motion.div>
          </Show>
        </Presence>
      </Dialog.Scrim>
    </Portal>
  );
}

const Stage = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    padding: "72px 24px 28px",
    touchAction: "none",
    userSelect: "none",
    "&[data-many]": { padding: "72px 84px 100px" },
    "@media (max-width: 640px)": { padding: "68px 10px 20px", "&[data-many]": { padding: "68px 10px 92px" } },
    "& .room": { containerType: "size", display: "grid", placeItems: "center", width: "100%", height: "100%" },
    "& .frame": {
      display: "grid",
      // slides in from the side you are going to
      "&[data-slide]": { animation: "gangioPictureIn 0.18s cubic-bezier(.23,1,.32,1)" },
      "@media (prefers-reduced-motion: reduce)": { "&[data-slide]": { animation: "none" } },
    },
    "& .picture": {
      display: "block",
      width: "100%",
      height: "100%",
      minHeight: 0,
      maxWidth: "inherit",
      maxHeight: "inherit",
      objectFit: "contain",
      borderRadius: "8px",
      backgroundSize: "100% 100%",
      boxShadow: "0 16px 48px rgba(0, 0, 0, 0.5)",
      willChange: "transform",
    },
  },
});

/** Floating controls along the top, over the image */
const Hud = styled("div", {
  base: {
    position: "absolute",
    top: "16px",
    left: "16px",
    right: "16px",
    zIndex: 2,
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    pointerEvents: "none",
    "@media (max-width: 640px)": { top: "10px", left: "10px", right: "10px", gap: "8px" },
  },
});

/** Dark translucent pill, micup-style */
const Pill = styled("div", {
  base: {
    pointerEvents: "auto",
    display: "flex",
    alignItems: "center",
    gap: "2px",
    padding: "4px",
    minWidth: 0,
    borderRadius: "14px",
    color: "white",
    background: "rgba(0, 0, 0, 0.58)",
    border: "1px solid rgba(255, 255, 255, 0.11)",
    boxShadow: "0 10px 28px rgba(0, 0, 0, 0.42)",
    backdropFilter: "blur(12px)",

    "&.info": {
      gap: "10px",
      minHeight: "46px",
      padding: "6px 14px 6px 10px",
      maxWidth: "min(420px, 50vw)",
      color: "rgba(255, 255, 255, 0.72)",
    },
    "& .count, & .percent": {
      fontFamily: "var(--fonts-monospace, ui-monospace, monospace)",
      fontSize: "13px",
      fontWeight: 700,
      color: "white",
    },
    "& .count": { flexShrink: 0, padding: "4px 8px", borderRadius: "8px", background: "rgba(255, 255, 255, 0.14)" },
    "& .text": { display: "flex", flexDirection: "column", minWidth: 0, lineHeight: "1.2" },
    "& .name": {
      color: "white",
      fontSize: "14px",
      fontWeight: 600,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .size": { fontSize: "12px", color: "rgba(255, 255, 255, 0.6)" },

    "& button, & a": {
      all: "unset",
      display: "grid",
      placeItems: "center",
      width: "38px",
      height: "38px",
      borderRadius: "10px",
      cursor: "pointer",
      color: "white",
      transition: "background 0.15s ease-out",
    },
    "& button.percent": { width: "54px", fontFamily: "var(--fonts-monospace, ui-monospace, monospace)", fontSize: "13px", fontWeight: 700 },
    "& button:hover, & a:hover": { background: "rgba(255, 255, 255, 0.14)" },
    "& button:active, & a:active": { transform: "translateY(1px)" },
    "& button:focus-visible, & a:focus-visible": { boxShadow: "0 0 0 2px #7C5CFF" },
    "& button:disabled": { opacity: 0.35, cursor: "default", background: "none" },
    "& .sep": { width: "1px", height: "20px", margin: "0 4px", background: "rgba(255, 255, 255, 0.16)" },
    // fingers pinch, so the name gets the room
    "@media (max-width: 640px)": { "& .zoom, & .percent, & .sep": { display: "none" } },
  },
});

/** Previous and next, at the sides */
const side = css({
  position: "absolute",
  top: "50%",
  zIndex: 2,
  display: "grid",
  placeItems: "center",
  width: "48px",
  height: "48px",
  marginTop: "-32px",
  padding: 0,
  border: "1px solid rgba(255, 255, 255, 0.11)",
  borderRadius: "16px",
  cursor: "pointer",
  color: "white",
  background: "rgba(0, 0, 0, 0.58)",
  backdropFilter: "blur(12px)",
  transition: "background 0.15s ease-out, transform 0.15s ease-out",
  "&[data-side=left]": { left: "18px" },
  "&[data-side=right]": { right: "18px" },
  _hover: { background: "rgba(60, 60, 68, 0.9)" },
  "&:active": { transform: "scale(0.94)" },
  "&:focus-visible": { outline: "2px solid #7C5CFF" },
  "@media (max-width: 640px)": {
    width: "38px",
    height: "38px",
    borderRadius: "13px",
    "&[data-side=left]": { left: "8px" },
    "&[data-side=right]": { right: "8px" },
  },
});

/** Every picture of the message, small */
const Strip = styled("div", {
  base: {
    position: "absolute",
    left: "50%",
    bottom: "16px",
    zIndex: 2,
    display: "flex",
    gap: "6px",
    maxWidth: "calc(100% - 24px)",
    padding: "6px",
    overflowX: "auto",
    scrollbarWidth: "none",
    transform: "translateX(-50%)",
    borderRadius: "16px",
    background: "rgba(0, 0, 0, 0.58)",
    border: "1px solid rgba(255, 255, 255, 0.11)",
    backdropFilter: "blur(12px)",
    "& button": {
      flexShrink: 0,
      width: "52px",
      height: "52px",
      padding: 0,
      overflow: "hidden",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      opacity: 0.5,
      background: "rgba(255, 255, 255, 0.08)",
      transition: "opacity 0.15s ease-out",
      _hover: { opacity: 0.85 },
      "&[aria-current]": { opacity: 1, boxShadow: "inset 0 0 0 2px #7C5CFF" },
      "&:focus-visible": { outline: "2px solid #7C5CFF" },
    },
    "& img, & video": { display: "block", width: "100%", height: "100%", objectFit: "cover" },
    "& button[aria-current] :is(img, video)": { padding: "3px", borderRadius: "10px" },
  },
});
