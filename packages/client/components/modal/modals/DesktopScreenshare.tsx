import { createSignal, For, Show, createEffect, onCleanup } from "solid-js";
import { createStore, reconcile } from "solid-js/store";
import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";
import { Dialog, DialogProps, Button } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { Modals } from "../types";

const TABS = ["Applications", "Entire Screen"] as const;
type TabType = typeof TABS[number];

type DesktopSource = {
  id: string;
  name: string;
  display_id: string;
  thumbnailDataUrl: string;
  appIconDataUrl?: string;
};

export function DesktopScreenshareModal(props: DialogProps & Modals & { type: "desktop_screenshare" }) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<TabType>("Applications");

  // sources live in a keyed store: a refresh only swaps thumbnails in place, so cards never
  // re-mount, flicker or lose the selection while you are choosing
  const [sources, setSources] = createStore<DesktopSource[]>([]);
  const [loaded, setLoaded] = createSignal(false);
  const [picked, setPicked] = createSignal<string>();

  createEffect(() => {
    const windows = tab() === "Applications";
    setPicked(undefined);
    setLoaded(false);
    setSources([]);
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        if (document.hidden) return;
        const next: DesktopSource[] = await (window as any).native.getDesktopSources({
          types: [windows ? "window" : "screen"],
          thumbnailSize: { width: 320, height: 180 },
          fetchWindowIcons: windows,
        });
        if (!disposed) setSources(reconcile(next, { key: "id", merge: true }));
      } catch {
        if (!disposed) setSources([]);
      } finally {
        if (!disposed) {
          setLoaded(true);
          timer = setTimeout(refresh, 5000);
        }
      }
    }
    void refresh();
    onCleanup(() => { disposed = true; clearTimeout(timer); });
  });

  const filteredSources = () => {
    return sources.filter((s) => s.id.startsWith(tab() === "Applications" ? "window" : "screen"));
  };

  const start = (id = picked()) => {
    const source = sources.find((s) => s.id === id);
    if (!source) return false;
    props.callback(source.id, source.name);
    props.onClose();
  };

  const handleClose = () => {
    props.callback(undefined);
    props.onClose();
  };

  // Prevent default close behavior since we want to pass undefined if canceled.
  const handlePropClose = () => {
    handleClose();
  };

  return (
    <Dialog
      show={props.show}
      onClose={handlePropClose}
      title={<Trans>Share your screen</Trans>}
      actions={[
        { text: t`Cancel`, onClick: handleClose },
        { text: t`Start sharing`, isDisabled: !sources.some((s) => s.id === picked()), onClick: () => start() ?? false },
      ]}
      minWidth={900}
    >
      <Wrap>
        <Segments role="tablist">
          <For each={TABS}>
            {(id) => (
              <button
                type="button"
                role="tab"
                aria-selected={tab() === id}
                data-on={tab() === id ? "" : undefined}
                onClick={() => { setTab(id); setPicked(undefined); }}
              >
                {id === "Applications" ? t`Applications` : t`Entire Screen`}
              </button>
            )}
          </For>
        </Segments>

        <Tip>
          <Symbol size={16}>info</Symbol>
          <span>
            <Trans>
              Game missing or black when you click away? Switch it to Borderless Fullscreen. Audio sharing works in the Gangio desktop app.
            </Trans>
          </span>
        </Tip>

        <Show
          when={loaded()}
          fallback={
            <Empty>
              <Trans>Loading sources…</Trans>
            </Empty>
          }
        >
          <Show
            when={filteredSources().length}
            fallback={
              <Empty>
                <Trans>Nothing to share here yet.</Trans>
              </Empty>
            }
          >
            <Grid>
              <For each={filteredSources()}>
                {(source) => {
                  const hasThumb = () => !!source.thumbnailDataUrl && source.thumbnailDataUrl.length > 30;
                  const hasIcon = () => !!source.appIconDataUrl && source.appIconDataUrl.length > 30;
                  return (
                    <Source
                      type="button"
                      data-picked={picked() === source.id ? "" : undefined}
                      onClick={() => setPicked(source.id)}
                      onDblClick={() => start(source.id)}
                    >
                      <div class="shot">
                        <Show when={hasThumb()} fallback={<Symbol size={40}>screenshot_monitor</Symbol>}>
                          <img
                            src={source.thumbnailDataUrl}
                            alt=""
                            onError={(e) => {
                              e.currentTarget.style.opacity = "0";
                            }}
                          />
                        </Show>
                        <Show when={hasIcon()}>
                          <img
                            class="app"
                            src={source.appIconDataUrl!}
                            alt=""
                            onError={(e) => {
                              e.currentTarget.style.opacity = "0";
                            }}
                          />
                        </Show>
                      </div>
                      <span class="name">{source.name}</span>
                    </Source>
                  );
                }}
              </For>
            </Grid>
          </Show>
        </Show>
      </Wrap>
    </Dialog>
  );
}

const Wrap = styled("div", {
  base: {
    width: "min(900px, 88vw)",
    height: "min(560px, 68vh)",
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    minHeight: 0,
  },
});

const Segments = styled("div", {
  base: {
    display: "flex",
    gap: "4px",
    padding: "4px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-highest)",

    "& button": {
      flex: "1 1 0",
      padding: "10px 16px",
      borderRadius: "10px",
      fontSize: "15px",
      fontWeight: 600,
      cursor: "pointer",
      background: "transparent",
      color: "var(--md-sys-color-on-surface-variant)",
      transition: "background .15s, color .15s",
    },
    "& button:hover": { color: "var(--md-sys-color-on-surface)" },
    "& button[data-on]": { background: "var(--md-sys-color-surface-container-low)", color: "var(--md-sys-color-on-surface)" },
  },
});

const Tip = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    padding: "0 4px",
    fontSize: "12.5px",
    lineHeight: 1.45,
    color: "var(--md-sys-color-on-surface-variant)",
    "& svg, & span:first-child": { flexShrink: 0, marginTop: "1px" },
  },
});

const Empty = styled("div", {
  base: {
    flex: 1,
    display: "grid",
    placeItems: "center",
    color: "var(--md-sys-color-on-surface-variant)",
    fontSize: "14px",
  },
});

const Grid = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gridAutoRows: "max-content",
    gap: "18px 16px",
    padding: "2px 6px 6px 2px",
  },
});

const Source = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "9px",
    minWidth: 0,
    padding: 0,
    cursor: "pointer",
    textAlign: "left",
    background: "transparent",

    "& .shot": {
      position: "relative",
      aspectRatio: "16 / 9",
      padding: "4px",
      borderRadius: "12px",
      overflow: "hidden",
      background: "#000",
      display: "grid",
      placeItems: "center",
      color: "var(--md-sys-color-on-surface-variant)",
      boxShadow: "inset 0 0 0 2px rgba(255,255,255,.14)",
      transition: "box-shadow .14s",
    },
    "&:hover .shot": { boxShadow: "inset 0 0 0 2px rgba(255,255,255,.3)" },
    "&[data-picked] .shot": { boxShadow: "inset 0 0 0 3px #7C5CFF" },
    "& .shot > img:first-child": { width: "100%", height: "100%", objectFit: "contain", borderRadius: "8px" },
    "& .app": {
      position: "absolute",
      right: "10px",
      bottom: "10px",
      width: "24px",
      height: "24px",
      borderRadius: "6px",
    },
    "& .name": {
      padding: "0 4px",
      fontSize: "14.5px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
    "&[data-picked] .name": { color: "#fff" },
  },
});
