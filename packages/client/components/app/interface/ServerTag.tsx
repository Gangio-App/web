import { Match, Show, Switch, createResource, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { type ServerTag as Tag, tagFor, tagIconURL } from "@revolt/common/lib/gangio";
import { useNavigate } from "@revolt/routing";
import { Avatar, Tooltip } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** Which tag card is open, and where to put it */
const [openCard, setOpenCard] = createSignal<{ server: string; rect: DOMRect }>();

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
              onClick={(e) => {
                e.stopPropagation();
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

interface TagServerInfo {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  banner: string | null;
  members: number;
  created: number;
  level: number;
  invite: string | null;
  tag: Tag;
}

/**
 * Mounted once at the app root: the card that opens when you click someone's server tag
 */
export function TagCardHost() {
  return (
    <Show when={openCard()} keyed>
      {(card) => <TagCard server={card.server} rect={card.rect} />}
    </Show>
  );
}

function TagCard(props: { server: string; rect: DOMRect }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const [info] = createResource(
    () => props.server,
    (id) =>
      fetch(`/api/social/public/tag-server/${id}`)
        .then((r) => (r.ok ? (r.json() as Promise<TagServerInfo>) : undefined))
        .catch(() => undefined),
  );

  const close = () => setOpenCard(undefined);
  const member = () => !!client().servers.get(props.server);

  const WIDTH = 320;
  const pos = () => {
    const r = props.rect;
    let left = r.right + 10;
    if (left + WIDTH > window.innerWidth - 12) left = Math.max(12, r.left - WIDTH - 10);
    const top = Math.max(12, Math.min(r.top - 40, window.innerHeight - 440));
    return { left: `${left}px`, top: `${top}px` };
  };

  onMount(() => {
    const away = () => close();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    window.addEventListener("resize", away);
    onCleanup(() => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("resize", away);
    });
  });

  const est = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: "short", year: "numeric" });

  function go() {
    const i = info();
    close();
    if (member()) navigate(`/server/${props.server}`);
    else if (i?.invite) navigate(`/invite/${i.invite}`);
  }

  return (
    <Portal>
      <Card style={pos()} on:mousedown={(e) => e.stopPropagation()}>
        <Show
          when={info()}
          fallback={
            <div class="loading">
              <Show when={info.loading} fallback={<Trans>This server tag isn't available right now.</Trans>}>
                <i class="spin" />
              </Show>
            </div>
          }
        >
          {(i) => (
            <>
              <div
                class="banner"
                style={i().banner ? { "background-image": `url('/autumn/banners/${i().banner}')` } : undefined}
              />
              <div class="body">
                <div class="icon">
                  <Avatar
                    size={64}
                    shape="rounded-square"
                    src={i().icon ? `/autumn/icons/${i().icon}` : undefined}
                    fallback={i().name}
                  />
                </div>
                <div class="name">
                  <strong>{i().name}</strong>
                  <TagPill server={i().id} tag={i().tag} />
                </div>
                <div class="meta">
                  <span>
                    <i class="dot" />
                    {(() => {
                      const count = i().members.toLocaleString();
                      return t`${count} Members`;
                    })()}
                  </span>
                  <span>
                    {(() => {
                      const date = est(i().created);
                      return t`Est. ${date}`;
                    })()}
                  </span>
                </div>
                <Show when={i().description}>
                  <p>{i().description}</p>
                </Show>
                <button type="button" disabled={!member() && !i().invite} onClick={go}>
                  {member() ? (
                    <Trans>Go to server</Trans>
                  ) : i().invite ? (
                    <Trans>Join server</Trans>
                  ) : (
                    <Trans>Invite only</Trans>
                  )}
                </button>
              </div>
            </>
          )}
        </Show>
      </Card>
    </Portal>
  );
}

const Card = styled("div", {
  base: {
    position: "fixed",
    zIndex: 1000,
    width: "320px",
    overflow: "hidden",
    borderRadius: "18px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 18px 48px -12px rgba(0,0,0,0.5), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    animation: "gangioFadeUp 0.18s ease-out both",
    "& .loading": { display: "grid", placeItems: "center", minHeight: "120px", padding: "20px", fontSize: "13px", textAlign: "center", color: "var(--md-sys-color-on-surface-variant)" },
    "& .spin": {
      width: "20px",
      height: "20px",
      borderRadius: "50%",
      border: "2px solid currentColor",
      borderTopColor: "transparent",
      animation: "spin 0.8s linear infinite",
    },
    "& .banner": {
      height: "96px",
      backgroundSize: "cover",
      backgroundPosition: "center",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .banner[style]": { backgroundSize: "cover", backgroundPosition: "center" },
    "& .body": { position: "relative", display: "flex", flexDirection: "column", gap: "6px", padding: "0 16px 16px" },
    "& .icon": {
      width: "fit-content",
      marginTop: "-32px",
      marginBottom: "4px",
      padding: "4px",
      borderRadius: "20px",
      background: "var(--md-sys-color-surface-container)",
    },
    "& .name": { display: "flex", alignItems: "center", gap: "8px", minWidth: 0 },
    "& .name strong": { fontSize: "17px", fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .meta": { display: "flex", flexDirection: "column", gap: "2px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .meta span": { display: "inline-flex", alignItems: "center", gap: "6px" },
    "& .dot": { width: "8px", height: "8px", borderRadius: "50%", background: "var(--md-sys-color-outline)" },
    "& p": {
      margin: "4px 0 0",
      fontSize: "13px",
      lineHeight: 1.5,
      overflow: "hidden",
      display: "block",
      lineClamp: "4",
      wordBreak: "break-word",
    },
    "& button": {
      height: "38px",
      marginTop: "10px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.06)" },
      _disabled: {
        cursor: "default",
        filter: "none",
        color: "var(--md-sys-color-on-surface-variant)",
        background: "var(--md-sys-color-surface-container-highest)",
      },
    },
  },
});
