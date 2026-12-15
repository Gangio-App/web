import { Match, Show, Switch, createSignal } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { type ServerTag as Tag, tagFor, tagIconURL } from "@revolt/common/lib/gangio";
import { Tooltip } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Which tag card is open, and where to put it.
 * The card itself lives in ServerTagCard.tsx (mounted at the app root) so this
 * file, which @revolt/ui imports, doesn't pull in the client or router.
 */
const [openCard, setOpenCard] = createSignal<{ server: string; rect: DOMRect }>();
export { openCard, setOpenCard };

/**
 * Server tag a user wears next to their name (unlocked by server boosts)
 */
export function ServerTag(props: { userId?: string }) {
  const { t } = useLingui();
  const tag = () => tagFor(props.userId);

  return (
    <Show when={tag()}>
      {(s) => {
        const serverName = s().name;
        return (
          <Tooltip content={t`Server tag of ${serverName}`} placement="top">
            <span
              class="gangio-tag-button"
              role="button"
              tabIndex={0}
              style={{ cursor: "pointer", display: "inline-flex" }}
              on:mousedown={(e) => e.stopPropagation()}
              // native listener: the name around us opens the profile on click, and
              // Solid's delegated onClick would run only after that already happened
              on:click={(e) => {
                e.stopPropagation();
                e.preventDefault();
                const server = s().server;
                setOpenCard((cur) =>
                  cur?.server === server ? undefined : { server, rect: e.currentTarget.getBoundingClientRect() },
                );
              }}
            >
              <TagPill server={s().server} tag={s()} />
            </span>
          </Tooltip>
        );
      }}
    </Show>
  );
}

/**
 * The tag itself: badge + short text, tinted with the tag colour
 */
export function TagPill(props: {
  server: string;
  tag: Pick<Tag, "tag" | "icon" | "badge" | "color" | "v">;
  /** Local preview of an uploaded icon (data URL) */
  preview?: string;
  size?: "sm" | "md";
}) {
  const badge = () => props.tag.badge ?? "server";

  return (
    <Pill
      data-size={props.size ?? "sm"}
      data-tinted={props.tag.color ? "" : undefined}
      style={props.tag.color ? { "--tag": props.tag.color } : undefined}
    >
      <Switch
        fallback={
          <Show when={props.tag.icon} fallback={<span class="dot" />}>
            <img src={`/autumn/icons/${props.tag.icon}`} alt="" draggable={false} />
          </Show>
        }
      >
        <Match when={badge() === "custom"}>
          <img
            class="custom"
            src={props.preview ?? tagIconURL(props.server, props.tag.v)}
            alt=""
            draggable={false}
          />
        </Match>
        <Match when={badge().startsWith("sym:")}>
          <span class="sym">
            <Symbol fill>{badge().slice(4)}</Symbol>
          </span>
        </Match>
      </Switch>
      {props.tag.tag}
    </Pill>
  );
}

const Pill = styled("span", {
  base: {
    "--tag": "var(--md-sys-color-primary)",
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    flexShrink: 0,
    height: "18px",
    padding: "0 6px 0 3px",
    borderRadius: "6px",
    fontSize: "10.5px",
    fontWeight: 800,
    letterSpacing: "0.05em",
    lineHeight: 1,
    whiteSpace: "nowrap",
    verticalAlign: "middle",
    color: "var(--md-sys-color-on-surface)",
    background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    userSelect: "none",
    "&[data-tinted]": {
      background: "color-mix(in srgb, var(--tag) 16%, transparent)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--tag) 34%, transparent)",
    },
    "& img, & .dot": {
      width: "13px",
      height: "13px",
      borderRadius: "4px",
      objectFit: "cover",
    },
    "& img.custom": { borderRadius: 0, objectFit: "contain", imageRendering: "auto" },
    "& .dot": { background: "var(--tag)" },
    "& .sym": {
      display: "grid",
      placeItems: "center",
      width: "13px",
      height: "13px",
      fontSize: "13px",
      color: "var(--tag)",
    },
    "&[data-size=md]": {
      height: "26px",
      gap: "6px",
      padding: "0 9px 0 5px",
      borderRadius: "8px",
      fontSize: "14px",
      "& img, & .dot, & .sym": { width: "18px", height: "18px", fontSize: "18px" },
    },
  },
});

