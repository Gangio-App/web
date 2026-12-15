import {
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from "solid-js";
import { Portal } from "solid-js/web";
import { Motion, Presence } from "solid-motionone";

import Panzoom, { PanzoomObject } from "@panzoom/panzoom";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";

export function ImageViewerModal(
  props: DialogProps & Modals & { type: "image_viewer" },
) {
  const [ref, setRef] = createSignal<HTMLElement>();

  let panzoom: PanzoomObject;

  createEffect(
    on(
      () => ref(),
      (ref) => {
        if (ref) {
          ref.addEventListener("mousedown", (e) => {
            // prevent panzoom from panning when
            // context menu is triggered (or other
            // non-dragging buttons are used!)
            if (e.button !== 0) {
              e.preventDefault();
            }
          });

          const zoom = Panzoom(ref, {
            minScale: 0.1,
            maxScale: 5,
          });

          panzoom = zoom;

          function onMouseWheel(event: WheelEvent) {
            zoom.zoom(zoom.getScale() - event.deltaY / 1000);
          }

          document.addEventListener("mousewheel", onMouseWheel as never);

          onCleanup(() => {
            document.removeEventListener("mousewheel", onMouseWheel as never);
            zoom.destroy();
          });
        }
      },
    ),
  );

  return (
    <Portal mount={document.getElementById("floating")!}>
      <Dialog.Scrim
        dark
        padding={false}
        overflow={false}
        show={props.show}
        onClick={props.onClose}
      >
        <Presence>
          <Show when={props?.show}>
            <Motion.div
              class={css({
                display: "flex",
                alignItems: "center",
                justifyContent: "center",

                minHeight: 0,
                width: "100%",
                height: "100%",

                padding: "72px 24px 32px",
                backdropFilter: "blur(5px)",
              })}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{
                duration: 0.18,
                easing: [0.17, 0.67, 0.58, 0.98],
              }}
            >
              <Hud>
                <Show when={props.file} fallback={<div />}>
                  <Pill class="info" onClick={(e) => e.stopPropagation()}>
                    <Symbol size={20}>image</Symbol>
                    <div class="text">
                      <span class="name">{props.file!.filename}</span>
                      <span class="size">{props.file!.humanReadableSize}</span>
                    </div>
                  </Pill>
                </Show>
                <Pill onClick={(e) => e.stopPropagation()}>
                  <button type="button" title="Zoom out" onClick={() => panzoom?.zoomOut()}>
                    <Symbol size={20}>zoom_out</Symbol>
                  </button>
                  <button type="button" title="Zoom in" onClick={() => panzoom?.zoomIn()}>
                    <Symbol size={20}>zoom_in</Symbol>
                  </button>
                  <button type="button" title="Reset" onClick={() => panzoom?.reset()}>
                    <Symbol size={20}>fit_screen</Symbol>
                  </button>
                  <Show when={props.file}>
                    <a
                      target="_blank"
                      title="Download"
                      href={props.file?.originalUrl}
                      download={props.file?.filename}
                    >
                      <Symbol size={20}>download</Symbol>
                    </a>
                  </Show>
                  <Show when={props.embed || props.gif}>
                    <a
                      target="_blank"
                      rel="noreferrer"
                      title="Open in browser"
                      href={props.embed?.url || props.gif?.url}
                    >
                      <Symbol size={20}>open_in_new</Symbol>
                    </a>
                  </Show>
                  <span class="sep" />
                  <button type="button" title="Close" onClick={props.onClose}>
                    <Symbol size={20}>close</Symbol>
                  </button>
                </Pill>
              </Hud>
              <Switch>
                <Match when={props.file}>
                  <Image
                    ref={setRef}
                    style={{
                      "aspect-ratio": `${(props.file!.metadata as { width: number }).width}/${(props.file!.metadata as { height: number }).height}`,
                    }}
                    src={props.file!.originalUrl}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Match>
                <Match when={props.embed}>
                  <Image
                    ref={setRef}
                    style={{
                      "aspect-ratio": `${props.embed!.width}/${props.embed!.height}`,
                    }}
                    src={props.embed!.proxiedURL}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Match>
                <Match when={props.gif}>
                  <Video
                    ref={setRef}
                    loop
                    muted
                    autoplay
                    style={{
                      "aspect-ratio": `${props.gif!.width}/${props.gif!.height}`,
                    }}
                    src={props.gif!.url}
                    onClick={(e) => e.stopPropagation()}
                  />
                </Match>
              </Switch>
            </Motion.div>
          </Show>
        </Presence>
      </Dialog.Scrim>
    </Portal>
  );
}

const Image = styled("img", {
  base: {
    minHeight: 0,
    maxWidth: "100%",
    maxHeight: "100%",
    objectFit: "contain",
    borderRadius: "8px",
    boxShadow: "0 16px 48px rgba(0, 0, 0, 0.5)",
    cursor: "grab",
  },
});

const Video = styled("video", {
  base: {
    minHeight: 0,
    maxWidth: "100%",
    maxHeight: "100%",
    objectFit: "contain",
    borderRadius: "8px",
    boxShadow: "0 16px 48px rgba(0, 0, 0, 0.5)",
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
      padding: "6px 14px 6px 10px",
      maxWidth: "min(420px, 50vw)",
      color: "rgba(255, 255, 255, 0.72)",
    },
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
    "& button:hover, & a:hover": { background: "rgba(255, 255, 255, 0.14)" },
    "& button:active, & a:active": { transform: "translateY(1px)" },
    "& .sep": { width: "1px", height: "20px", margin: "0 4px", background: "rgba(255, 255, 255, 0.16)" },
  },
});
