import { For, Show, createSignal, lazy, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { genesisTierIcon, useActiveGenesis } from "@revolt/app/interface/GenesisIcon";
import { ProfileFrameOverlay } from "@revolt/app/interface/ProfileFrame";
import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import type { Catalog } from "./Genesis";
import { tilt } from "./GenesisShowcase";

const GenesisPurchase = lazy(() => import("./Genesis").then((m) => ({ default: m.GenesisPurchase })));

/**
 * When to offer Genesis. Rarely, and only to people who know Gangio by now:
 *  - never in the first days of an account
 *  - after a week's worth of days in the app, or a day after they looked at
 *    Genesis themselves and left without it
 *  - at most every two weeks, and much later once they said no twice
 */
const DAY = 86_400_000;
const NEW_ACCOUNT = 3 * DAY;
const ACTIVE_DAYS = 7;
const AFTER_LOOKING = DAY;
const PAUSE = 14 * DAY;
const LONG_PAUSE = 60 * DAY;

type Memory = {
  /** days they opened the app, stops at ACTIVE_DAYS */
  days: number;
  lastDay?: string;
  /** when they last looked at Genesis */
  looked?: number;
  /** when it was last offered */
  shown?: number;
  /** times they said no in a row */
  no: number;
};

const key = (user: string) => `gangio:genesis-offer:${user}`;

function recall(user: string): Memory {
  try {
    return { days: 0, no: 0, ...JSON.parse(localStorage.getItem(key(user)) || "{}") };
  } catch {
    return { days: 0, no: 0 };
  }
}

function remember(user: string, change: Partial<Memory>) {
  try {
    localStorage.setItem(key(user), JSON.stringify({ ...recall(user), ...change }));
  } catch {
    /* storage is optional */
  }
}

/** They opened the Genesis page, so it means something to them */
export function noteGenesisInterest(user?: string) {
  if (user) remember(user, { looked: Date.now() });
}

export function offerIsDue(m: Memory, accountAge: number, now = Date.now()) {
  if (accountAge < NEW_ACCOUNT) return false;
  if (m.shown && now - m.shown < (m.no >= 2 ? LONG_PAUSE : PAUSE)) return false;
  return m.days >= ACTIVE_DAYS || (!!m.looked && now - m.looked >= AFTER_LOOKING);
}

type Offer = { trial: boolean; price: string; coins: number; boosts: number };

const PLAN = "genesis_1m";

/** Someone who typed this recently is in the middle of something */
const TYPING = 15_000;

/** Decides when the Genesis window opens. `hidden` = not now (in a call, another card is up) */
export function GenesisOffer(props: { hidden: boolean }) {
  const client = useClient();
  const state = useState();
  const modals = useModals();
  const member = useActiveGenesis();
  const [offer, setOffer] = createSignal<Offer & { catalog: Catalog }>();
  const [paying, setPaying] = createSignal(false);
  const id = () => client().user?.id;

  let typed = 0;
  const onKey = () => (typed = Date.now());
  document.addEventListener("keydown", onKey, true);
  const busy = () => props.hidden || document.hidden || modals.modals.length > 0 || Date.now() - typed < TYPING;

  /** Counts today, then asks the server whether they are a member already */
  async function check() {
    const user = id();
    if (!user || offer()) return;
    const today = new Date().toDateString();
    const m = recall(user);
    if (m.lastDay !== today) remember(user, { lastDay: today, days: Math.min(ACTIVE_DAYS, m.days + 1) });
    if (busy() || member() || !offerIsDue(recall(user), Date.now() - +client().user!.createdAt)) return;
    try {
      const [me, catalog] = await Promise.all([
        fetch("/api/billing/public/me", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: state.auth.getSession()?.token }),
        }).then((r) => (r.ok ? r.json() : undefined)),
        fetch("/api/billing/public/catalog").then((r) => r.json()),
      ]);
      const plan = catalog?.plans?.[PLAN];
      // nothing to offer while payments are only being tested
      if (!me || me.active || !catalog.ready || catalog.mode === "sandbox" || !plan?.available) return;
      if (id() !== user || busy()) return;
      setOffer({ trial: !!me.trial_eligible, price: plan.price, coins: catalog.monthly_coins, boosts: catalog.boost_slots, catalog });
      remember(user, { shown: Date.now() });
    } catch {
      /* another time */
    }
  }

  // let the app settle first, then wait for a calm moment
  const first = setTimeout(check, 20_000);
  const later = setInterval(check, 60_000);
  onCleanup(() => {
    clearTimeout(first);
    clearInterval(later);
    document.removeEventListener("keydown", onKey, true);
  });

  const close = (yes: boolean) => {
    const user = id();
    if (user) remember(user, { no: yes ? 0 : recall(user).no + 1, looked: undefined });
    if (yes) setPaying(true);
    else setOffer();
  };

  return (
    <Show when={offer()} keyed>
      {(o) => (
        <Show
          when={paying()}
          fallback={
            <Portal>
              <GenesisWindow {...o} onClose={close} />
            </Portal>
          }
        >
          <GenesisPurchase
            planKey={PLAN}
            catalog={o.catalog}
            trial={o.trial}
            onClose={() => {
              setPaying(false);
              setOffer();
            }}
          />
        </Show>
      )}
    </Show>
  );
}

const ORBIT = "/shop-assets/genesis-orbit";

/** Free next to Genesis, with you wearing it on the side */
export function GenesisWindow(props: Offer & { onClose: (yes: boolean) => void }) {
  const { t } = useLingui();
  const client = useClient();
  const [leaving, setLeaving] = createSignal(false);
  let dialog!: HTMLDialogElement;
  // the browser keeps the focus inside and closes on Escape
  onMount(() => dialog.showModal());

  function leave(yes: boolean) {
    if (leaving()) return;
    setLeaving(true);
    setTimeout(() => props.onClose(yes), 160);
  }

  const name = () => client().user?.displayName ?? "Gangio";
  /** what it is, free, with Genesis (true = included) */
  const rows = (): [string, string | undefined, string | true][] => [
    [t`Animated profile set`, undefined, true],
    [t`Screen share quality`, "1080p 30fps", "4K 60fps"],
    [t`Camera quality`, "720p 30fps", "1080p 60fps"],
    [t`Upload size`, "20 MB", "400 MB"],
    [t`Server boosts`, undefined, String(props.boosts)],
    [t`Gang Coins every month`, undefined, props.coins.toLocaleString() + (props.trial ? "*" : "")],
    [t`Gang Shop discount`, undefined, "10%"],
  ];
  const next = new Date();
  next.setMonth(next.getMonth() + 1);
  const date = next.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  const nextText = () => t`From ${date}`;
  const monthly = () => {
    const price = props.price;
    return t`${price} a month`;
  };
  const terms = () => {
    const price = props.price;
    return props.trial
      ? t`This free month turns into a subscription. Unless you cancel before ${date}, you'll be charged ${price} plus any taxes every month until you cancel. One free month per account.`
      : t`This is a subscription. You'll be charged ${price} plus any taxes today and every month until you cancel.`;
  };

  return (
    <Window
      ref={dialog}
      aria-labelledby="genesis-offer-title"
      data-leaving={leaving() ? "" : undefined}
      onCancel={(e: Event) => {
        e.preventDefault();
        leave(false);
      }}
      onClick={(e: MouseEvent) => e.target === dialog && leave(false)}
    >
      <div class="in">
        <button type="button" class="x" aria-label={t`Close`} onClick={() => leave(false)}>
          <Symbol size={20}>close</Symbol>
        </button>
        <div class="stage" aria-hidden="true">
          <div class="you" ref={tilt} data-tilt="10">
            <ProfileFrameOverlay frame={{ url: ORBIT, color: "#d7b493" }} scale={0.7} />
            <video src={`${ORBIT}/plate.webm`} autoplay muted loop playsinline />
            <Avatar size={84} src={client().user?.animatedAvatarURL} fallback={name()} frame={`${ORBIT}/frame.webp`} />
            <strong>
              <span>{name()}</span>
              <img src={genesisTierIcon(1)} width={18} height={18} alt="" />
            </strong>
          </div>
          <span class="note">
            <Trans>You with Genesis</Trans>
          </span>
        </div>
        <div class="copy">
          <div class="brand">
            <img src={genesisTierIcon(1)} width={36} height={36} alt="" />
            Genesis
          </div>
          <h2 id="genesis-offer-title">
            <Show when={props.trial} fallback={<Trans>Get more out of Gangio</Trans>}>
              <Trans>Your first month is free</Trans>
            </Show>
          </h2>
          <table>
            <thead>
              <tr>
                <td />
                <th scope="col">
                  <Trans>Free</Trans>
                </th>
                <th scope="col" class="g">
                  <img src={genesisTierIcon(1)} width={16} height={16} alt="" />
                  Genesis
                </th>
              </tr>
            </thead>
            <tbody>
              <For each={rows()}>
                {([label, free, genesis]) => (
                  <tr>
                    <th scope="row">{label}</th>
                    <td>{free ?? "—"}</td>
                    <td class="g">
                      <Show when={genesis === true} fallback={genesis}>
                        <Symbol size={18}>check</Symbol>
                      </Show>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
          <dl>
            <div>
              <dt>
                <Trans>Today</Trans>
              </dt>
              <dd>{props.trial ? "$0.00" : props.price}</dd>
            </div>
            <div>
              <dt>{nextText()}</dt>
              <dd>{monthly()}</dd>
            </div>
          </dl>
          <button type="button" class="cta gangio-trial" data-big autofocus onClick={() => leave(true)}>
            <Show when={props.trial} fallback={<Trans>Get Genesis</Trans>}>
              <Trans>Start your free month</Trans>
            </Show>
            <Symbol size={22}>arrow_forward</Symbol>
          </button>
          <div class="legal">
            <p>
              {terms()} <Trans>Cancel any time on the Genesis page.</Trans>
              <Show when={props.trial}>
                {" "}
                <Trans>*Monthly coins start with your first payment.</Trans>
              </Show>
            </p>
            <p>
              <Trans>
                By continuing you agree to the{" "}
                <a href="/terms" target="_blank" rel="noopener noreferrer">
                  Terms of Service
                </a>{" "}
                and the{" "}
                <a href="/terms/paid-services" target="_blank" rel="noopener noreferrer">
                  Paid Services Terms
                </a>
                . Payment is handled by Polar.
              </Trans>
            </p>
          </div>
        </div>
      </div>
    </Window>
  );
}

const Window = styled("dialog", {
  base: {
    width: "min(840px, calc(100vw - 32px))",
    maxHeight: "calc(100dvh - 32px)",
    margin: "auto",
    padding: 0,
    border: "none",
    borderRadius: "22px",
    overflow: "auto",
    scrollbarWidth: "thin",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 28px 70px -18px rgba(0, 0, 0, 0.8), inset 0 1px 0 rgba(255, 255, 255, 0.08)",
    animation: "gangioMenuRise 0.26s cubic-bezier(.23, 1, .32, 1)",
    transition: "opacity 0.16s, transform 0.16s",
    "&[data-leaving]": { opacity: 0, transform: "scale(0.98)" },
    "&::backdrop": { background: "rgba(0, 0, 0, 0.72)" },
    "& .in": { position: "relative", display: "grid", gridTemplateColumns: "300px 1fr" },
    "& button": { font: "inherit", cursor: "pointer" },
    "& .x": {
      position: "absolute",
      top: "14px",
      right: "14px",
      zIndex: 2,
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background 0.14s",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .stage": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "26px",
      padding: "44px 36px 28px",
      color: "#fff",
      background: "#0d0a1f url('/assets/web/genesis_page/genesis_page_header_bg.webp') 22% 40% / cover",
    },
    "& .note": { fontSize: "13px", fontWeight: 700, color: "rgba(255, 255, 255, 0.82)" },
    "& .you": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      width: "100%",
      paddingBottom: "32px",
      borderRadius: "18px",
      background: "#15122a",
      boxShadow: "0 24px 44px -20px rgba(0, 0, 0, 0.85)",
      transform: "perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
      transition: "transform 0.4s cubic-bezier(0.2, 0.8, 0.2, 1)",
      "& > video": { width: "100%", height: "116px", objectFit: "cover", borderRadius: "18px 18px 0 0", marginBottom: "-42px" },
      "& > strong": { display: "flex", alignItems: "center", gap: "7px", maxWidth: "84%", marginTop: "16px", fontSize: "18px", fontWeight: 800 },
      "& > strong span": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
      "& > strong img": { flexShrink: 0 },
    },
    "& .copy": { display: "flex", flexDirection: "column", minWidth: 0, padding: "24px 32px 22px" },
    "& .brand": { display: "flex", alignItems: "center", gap: "10px", fontSize: "17px", fontWeight: 800 },
    "& h2": { margin: "12px 0 10px", fontSize: "26px", fontWeight: 900, letterSpacing: "-0.02em", lineHeight: 1.15, textWrap: "balance" },
    "& table": { width: "100%", borderCollapse: "separate", borderSpacing: 0, fontSize: "13.5px", fontVariantNumeric: "tabular-nums" },
    "& tr > *": { height: "33px", padding: "0 10px", textAlign: "center", whiteSpace: "nowrap", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& tr > :first-child": { paddingLeft: 0, whiteSpace: "normal", textAlign: "left", color: "var(--md-sys-color-on-surface)" },
    "& tbody tr > *": { borderTop: "1px solid rgba(255, 255, 255, 0.06)" },
    "& thead th": { fontSize: "12.5px", fontWeight: 700 },
    // the Genesis side is one raised column
    "& tr > .g": {
      width: "124px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& thead .g": { borderRadius: "12px 12px 0 0" },
    "& thead .g img": { display: "inline-block", marginRight: "6px", verticalAlign: "-3px" },
    "& tbody tr:last-child .g": { borderRadius: "0 0 12px 12px" },
    "& tbody .g > *": { display: "block", width: "fit-content", marginInline: "auto" },
    // what it costs, before the button
    "& dl": {
      display: "grid",
      gridTemplateColumns: "1fr 1fr",
      margin: "16px 0 14px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& dl > div": { padding: "10px 14px" },
    "& dl > div + div": { borderInlineStart: "1px solid rgba(255, 255, 255, 0.06)" },
    "& dt": { fontSize: "12px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& dd": { margin: "2px 0 0", fontSize: "16px", fontWeight: 800, fontVariantNumeric: "tabular-nums" },
    "& .legal": { display: "grid", gap: "6px", marginTop: "18px" },
    "& .legal p": { margin: 0, fontSize: "11.5px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
    "& .legal a": { color: "var(--md-sys-color-on-surface)", textDecoration: "underline" },
    "@media (max-width: 720px)": {
      "& .in": { gridTemplateColumns: "1fr" },
      // the comparison matters more than the picture on a small screen
      "& .stage": { display: "none" },
      "& .copy": { padding: "22px 18px 18px" },
      "& h2": { fontSize: "22px" },
      "& table": { fontSize: "13px" },
      "& tr > *": { padding: "0 6px" },
      "& tr > .g": { width: "98px" },
    },
    "@media (prefers-reduced-motion: reduce)": { animation: "none", transition: "none" },
  },
});
