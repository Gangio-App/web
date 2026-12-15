import { For, Show, createMemo, createSignal, useContext } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { type SavedMedia, removeMedia, savedMedia } from "@revolt/common/lib/savedMedia";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { CompositionMediaPickerContext, PickerSearch } from "./CompositionMediaPicker";

type Filter = "all" | SavedMedia["kind"];

/**
 * Saved media: images, videos, audio and GIFs you kept from messages, ready to send again
 */
export function SavedMediaPicker() {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  const media = savedMedia(token());
  const [query, setQuery] = createSignal("");
  const [filter, setFilter] = createSignal<Filter>("all");

  const list = createMemo(() => {
    const q = query().trim().toLowerCase();
    return (media() ?? []).filter(
      (m) =>
        (filter() === "all" || m.kind === filter()) &&
        (!q || (m.name ?? m.url).toLowerCase().includes(q)),
    );
  });

  const filters: { key: Filter; icon: string; label: () => string }[] = [
    { key: "all", icon: "", label: () => t`All` },
    { key: "image", icon: "image", label: () => t`Images` },
    { key: "video", icon: "videocam", label: () => t`Videos` },
    { key: "audio", icon: "music_note", label: () => t`Audio` },
    { key: "gif", icon: "gif_box", label: () => t`GIFs` },
  ];

  return (
    <>
      <PickerSearch value={query()} placeholder={t`Search saved media`} onInput={setQuery} />
      <Chips>
        <For each={filters}>
          {(f) => (
            <button data-on={filter() === f.key ? "" : undefined} onClick={() => setFilter(f.key)}>
              <Show when={f.icon}>
                <Symbol size={16}>{f.icon}</Symbol>
              </Show>
              {f.label()}
            </button>
          )}
        </For>
      </Chips>
      <Body>
        <Show
          when={list().length}
          fallback={
            <Empty>
              <Show when={media()} fallback={<span class="spin" />}>
                <span class="ico">
                  <Symbol size={30}>bookmark</Symbol>
                </span>
                <strong>
                  <Show when={query() || filter() !== "all"} fallback={<Trans>No saved media</Trans>}>
                    <Trans>Nothing matches</Trans>
                  </Show>
                </strong>
                <span>
                  <Trans>Hover an image, video or voice message in chat and press the bookmark to keep it here.</Trans>
                </span>
              </Show>
            </Empty>
          }
        >
          <div class="grid">
            <For each={list()}>{(m, i) => <Tile item={m} index={i()} onRemove={() => removeMedia(token(), m.id)} />}</For>
          </div>
        </Show>
      </Body>
    </>
  );
}

function Tile(props: { item: SavedMedia; index: number; onRemove: () => void }) {
  const { t } = useLingui();
  const { onMessage, close } = useContext(CompositionMediaPickerContext);
  const send = () => {
    const m = props.item;
    onMessage(m.kind === "image" || m.kind === "gif" ? `![](${m.url})` : m.url);
    close();
  };
  return (
    <Item
      style={{ "animation-delay": `${Math.min(props.index, 12) * 25}ms` }}
      data-kind={props.item.kind}
      role="button"
      tabIndex={0}
      aria-label={props.item.name ?? t`Send`}
      onClick={send}
      onKeyDown={(e) => e.key === "Enter" && send()}
    >
      <Show
        when={props.item.kind === "image" || props.item.kind === "gif"}
        fallback={
          <Show
            when={props.item.kind === "video"}
            fallback={
              <span class="audio">
                <Symbol size={26}>graphic_eq</Symbol>
                <small>{props.item.name ?? t`Audio`}</small>
              </span>
            }
          >
            <video src={props.item.url} muted preload="metadata" />
            <span class="badge">
              <Symbol size={14} fill>
                play_arrow
              </Symbol>
            </span>
          </Show>
        }
      >
        <img src={props.item.url} alt="" loading="lazy" />
      </Show>
      <button
        class="remove"
        aria-label={t`Remove from saved media`}
        onClick={(e) => {
          e.stopPropagation();
          props.onRemove();
        }}
      >
        <Symbol size={15}>close</Symbol>
      </button>
    </Item>
  );
}

const Chips = styled("div", {
  base: {
    display: "flex",
    gap: "4px",
    padding: "0 10px",
    flexShrink: 0,
    overflowX: "auto",
    scrollbarWidth: "none",
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      height: "30px",
      padding: "0 10px",
      border: "none",
      borderRadius: "9px",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      whiteSpace: "nowrap",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "none",
      transition: "background 0.15s, color 0.15s",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
    "& button[data-on]": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
  },
});

const Body = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    overflowY: "auto",
    padding: "0 10px 10px",
    borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    paddingTop: "10px",
    "& .grid": { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" },
  },
});

const Item = styled("div", {
  base: {
    position: "relative",
    aspectRatio: "1",
    overflow: "hidden",
    borderRadius: "10px",
    cursor: "pointer",
    background: "var(--md-sys-color-surface-container-high)",
    animation: "gangioPopIn 0.3s cubic-bezier(.2,.9,.3,1.1) backwards",
    transition: "box-shadow 0.15s, transform 0.15s",
    "& img, & video": { display: "block", width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" },
    "& .audio": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "4px",
      height: "100%",
      padding: "8px",
      color: "var(--md-sys-color-primary)",
      "& small": {
        maxWidth: "100%",
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
        fontSize: "11px",
        color: "var(--md-sys-color-on-surface-variant)",
      },
    },
    "& .badge": {
      position: "absolute",
      left: "6px",
      bottom: "6px",
      display: "grid",
      placeItems: "center",
      width: "22px",
      height: "22px",
      borderRadius: "50%",
      color: "#fff",
      background: "rgba(0, 0, 0, 0.55)",
    },
    "& .remove": {
      position: "absolute",
      top: "5px",
      right: "5px",
      display: "grid",
      placeItems: "center",
      width: "22px",
      height: "22px",
      border: "none",
      borderRadius: "50%",
      color: "#fff",
      background: "rgba(0, 0, 0, 0.6)",
      cursor: "pointer",
      opacity: 0,
      transition: "opacity 0.15s, background 0.15s",
      _hover: { background: "#e5484d" },
    },
    _hover: { boxShadow: "0 0 0 2px var(--md-sys-color-primary)" },
    "&:hover .remove": { opacity: 1 },
    "&:active": { transform: "scale(0.97)" },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    height: "100%",
    padding: "24px",
    textAlign: "center",
    "& .ico": {
      display: "grid",
      placeItems: "center",
      width: "60px",
      height: "60px",
      marginBottom: "4px",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& strong": { fontSize: "17px", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
    "& span:not(.ico):not(.spin)": { maxWidth: "280px", fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .spin": {
      width: "22px",
      height: "22px",
      borderRadius: "50%",
      border: "2.5px solid color-mix(in srgb, var(--md-sys-color-on-surface) 20%, transparent)",
      borderTopColor: "var(--md-sys-color-primary)",
      animation: "spin 0.7s linear infinite",
    },
  },
});
