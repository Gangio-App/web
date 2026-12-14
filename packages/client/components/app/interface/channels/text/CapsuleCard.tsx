import { Show, createEffect, createResource, createSignal, on, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { fetchCapsule } from "@revolt/common/lib/capsules";
import { Markdown } from "@revolt/markdown";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * A time capsule posted in chat: locked with a countdown until it opens
 */
export function CapsuleCard(props: { id: string; authorId: string }) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [capsule, { refetch }] = createResource(
    () => props.id,
    (id) => fetchCapsule(token(), id).catch(() => null),
  );

  const [now, setNow] = createSignal(Date.now());
  const timer = setInterval(() => setNow(Date.now()), 1000);
  onCleanup(() => clearInterval(timer));

  const unlockAt = () => (capsule() ? new Date(capsule()!.unlock_at).getTime() : 0);
  const left = () => Math.max(0, unlockAt() - now());
  const open = () => !!capsule()?.unlocked || (!!capsule() && left() === 0);
  const mine = () => props.authorId === client().user?.id;

  // fetch the text the moment it opens
  createEffect(
    on(open, (isOpen, wasOpen) => {
      if (isOpen && wasOpen === false && !capsule()?.text) setTimeout(() => refetch(), 1500);
    }),
  );

  const countdown = () => {
    const s = Math.floor(left() / 1000);
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (d > 0) return t`${d}d ${h}h ${m}m`;
    if (h > 0) return t`${h}h ${m}m ${sec}s`;
    return t`${m}m ${sec}s`;
  };

  const when = () =>
    new Date(unlockAt()).toLocaleString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <Show
      when={capsule()}
      fallback={
        <Card data-state="locked">
          <div class="icon">
            <Symbol size={22}>hourglass_empty</Symbol>
          </div>
          <div class="body">
            <strong>
              <Trans>Time capsule</Trans>
            </strong>
            <span>{capsule.loading ? t`Loading…` : t`This capsule could not be found.`}</span>
          </div>
        </Card>
      }
    >
      <Card data-state={open() ? "open" : "locked"}>
        <div class="icon">
          <Symbol size={22} fill>
            {open() ? "lock_open" : "lock_clock"}
          </Symbol>
        </div>
        <div class="body">
          <div class="head">
            <strong>
              <Show when={open()} fallback={<Trans>Time capsule</Trans>}>
                <Trans>Time capsule opened</Trans>
              </Show>
            </strong>
            <span class="when">{when()}</span>
          </div>
          <Show
            when={open() && capsule()!.text}
            fallback={
              <Show
                when={!open()}
                fallback={
                  <span class="muted">
                    <Trans>Opening…</Trans>
                  </span>
                }
              >
                <div class="count">
                  <Trans>Opens in</Trans> <b>{countdown()}</b>
                </div>
                <Show when={mine() && capsule()!.text}>
                  <div class="peek">
                    <span class="muted">
                      <Trans>Only you can see this until then:</Trans>
                    </span>
                    <Markdown content={capsule()!.text!} />
                  </div>
                </Show>
              </Show>
            }
          >
            <div class="text">
              <Markdown content={capsule()!.text!} />
            </div>
          </Show>
        </div>
      </Card>
    </Show>
  );
}

const Card = styled("div", {
  base: {
    display: "flex",
    gap: "12px",
    maxWidth: "460px",
    marginBlock: "4px",
    padding: "12px 14px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
    border: "1px solid color-mix(in srgb, var(--md-sys-color-outline) 25%, transparent)",
    "& .icon": {
      flexShrink: 0,
      width: "40px",
      height: "40px",
      display: "grid",
      placeItems: "center",
      borderRadius: "12px",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent)",
    },
    "& .body": { display: "flex", flexDirection: "column", gap: "4px", minWidth: 0, flex: 1 },
    "& .head": { display: "flex", alignItems: "baseline", gap: "8px", flexWrap: "wrap" },
    "& .head strong": { fontSize: "14px" },
    "& .when": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .count": { fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .count b": { color: "var(--md-sys-color-on-surface)", fontVariantNumeric: "tabular-nums" },
    "& .muted": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .peek": {
      marginTop: "6px",
      padding: "8px 10px",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "&[data-state=open]": { animation: "gangioPop 0.35s ease-out" },
  },
});
