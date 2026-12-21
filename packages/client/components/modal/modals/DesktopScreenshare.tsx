import { createResource, createSignal, For, Show, createEffect, onCleanup } from "solid-js";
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

  const fetchSources = async () => {
    if ((window as any).native?.getDesktopSources) {
      return await (window as any).native.getDesktopSources({ 
        types: ["window", "screen"], 
        thumbnailSize: { width: 400, height: 400 }, 
        fetchWindowIcons: true 
      });
    }
    return [];
  };

  const [sources, { refetch }] = createResource<DesktopSource[]>(fetchSources);

  // Auto-refresh sources every 3 seconds while modal is open
  createEffect(() => {
    const interval = setInterval(() => refetch(), 3000);
    onCleanup(() => clearInterval(interval));
  });

  const filteredSources = () => {
    if (!sources()) return [];
    if (tab() === "Applications") {
      // Filter for windows, making sure we don't accidentally hide anything
      return sources()!.filter(s => s.id.startsWith("window"));
    } else {
      return sources()!.filter(s => s.id.startsWith("screen"));
    }
  };

  const handleSelect = (id: string, name?: string) => {
    props.callback(id, name);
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
      actions={[{ text: t`Cancel`, onClick: handleClose }]}
      minWidth={720}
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
                onClick={() => setTab(id)}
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
          when={sources.latest}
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
                    <Source type="button" onClick={() => handleSelect(source.id, source.name)}>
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
    width: "min(720px, 86vw)",
    height: "min(500px, 66vh)",
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    minHeight: 0,
  },
});

const Segments = styled("div", {
  base: {
    display: "flex",
    gap: "4px",
    padding: "4px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container-highest)",
    alignSelf: "flex-start",

    "& button": {
      padding: "7px 18px",
      borderRadius: "9px",
      fontSize: "14px",
      fontWeight: 600,
      cursor: "pointer",
      background: "transparent",
      color: "var(--md-sys-color-on-surface-variant)",
      transition: "background .15s, color .15s",
    },
    "& button:hover": { color: "var(--md-sys-color-on-surface)" },
    "& button[data-on]": { background: "#7C5CFF", color: "#fff" },
  },
});

const Tip = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    fontSize: "13px",
    lineHeight: 1.4,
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
    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
    gridAutoRows: "max-content",
    gap: "12px",
    paddingRight: "4px",
  },
});

const Source = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "6px 6px 10px",
    borderRadius: "14px",
    cursor: "pointer",
    textAlign: "left",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px var(--md-sys-color-outline-variant)",
    transition: "box-shadow .15s, background .15s",

    "&:hover": {
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 2px #7C5CFF",
    },
    "& .shot": {
      position: "relative",
      aspectRatio: "16 / 9",
      borderRadius: "9px",
      overflow: "hidden",
      background: "var(--md-sys-color-surface-container-highest)",
      display: "grid",
      placeItems: "center",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .shot > img:first-child": { width: "100%", height: "100%", objectFit: "cover" },
    "& .app": {
      position: "absolute",
      right: "6px",
      bottom: "6px",
      width: "24px",
      height: "24px",
      borderRadius: "6px",
    },
    "& .name": {
      padding: "0 6px",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
  },
});
