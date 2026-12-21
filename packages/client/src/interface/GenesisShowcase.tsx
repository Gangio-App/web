import { For, JSX, Show, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Server } from "stoat.js";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { GENESIS_TIERS, genesisTierIcon } from "@revolt/app/interface/GenesisIcon";
import { useClient } from "@revolt/client";
import { serverBoostLevel } from "@revolt/common/lib/gangio";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** Names of the five tiers */
export function useTierNames() {
  const { t } = useLingui();
  return (tier: number) => {
    switch (tier) {
      case 5:
        return t`Gold`;
      case 4:
        return t`Ruby`;
      case 3:
        return t`Amethyst`;
      case 2:
        return t`Sapphire`;
      default:
        return t`Genesis`;
    }
  };
}

/**
 * Fades a section in when it scrolls into view. Put `ref={reveal}` on it.
 */
export function reveal(el: HTMLElement) {
  el.dataset.reveal = "";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.dataset.in = "";
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          (e.target as HTMLElement).dataset.in = "";
          io.unobserve(e.target);
        }
      }
    },
    { threshold: 0.15 },
  );
  onMount(() => io.observe(el));
  onCleanup(() => io.disconnect());
}

/**
 * Tilts an element toward the pointer in 3D. Put `ref={tilt}` on it.
 */
export function tilt(el: HTMLElement) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const max = Number(el.dataset.tilt || 8);
  const move = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * max).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * max).toFixed(2)}deg`);
    el.style.setProperty("--gx", `${((x + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${((y + 0.5) * 100).toFixed(1)}%`);
  };
  const leave = () => {
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerleave", leave);
  onCleanup(() => {
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerleave", leave);
  });
}

const HERO_ART = "/assets/web/genesis_page/genesis_page_header_bg.webp";

/**
 * The top of the page: the silk artwork edge to edge, the Genesis mark
 * floating in 3D and following the pointer, and the main button in a moving
 * button. Fades into the page below.
 */
export function GenesisHero(props: {
  tier: number;
  active: boolean;
  monthsHeld: number;
  trial: boolean;
  onCta: () => void;
  /** Whether the main button is on screen (for the floating buy bar) */
  onCtaVisible?: (visible: boolean) => void;
  children?: JSX.Element;
}) {
  const name = useTierNames();
  const mark = () => (props.active ? props.tier || 1 : 1);
  const colour = () => GENESIS_TIERS[mark() - 1].colour;

  let stage!: HTMLDivElement;
  let cta: HTMLButtonElement | undefined;
  onMount(() => {
    // the art and the mark drift a little with the pointer
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const move = (e: PointerEvent) => {
        const r = stage.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        stage.style.setProperty("--px", x.toFixed(3));
        stage.style.setProperty("--py", y.toFixed(3));
      };
      stage.addEventListener("pointermove", move);
      onCleanup(() => stage.removeEventListener("pointermove", move));
    }
    if (cta && props.onCtaVisible) {
      const io = new IntersectionObserver(([e]) => props.onCtaVisible!(e.isIntersecting), { threshold: 0 });
      io.observe(cta);
      onCleanup(() => io.disconnect());
    }
  });

  return (
    <HeroStage ref={stage} style={{ "--tier": colour() } as JSX.CSSProperties}>
      <div class="art" aria-hidden="true">
        <img src={HERO_ART} alt="" draggable={false} />
        <span class="vignette" />
      </div>

      <div class="scene" aria-hidden="true">
        <span class="floor" />
        <div class="mark">
          <img src={genesisTierIcon(mark())} alt="" draggable={false} />
          <span class="glare" />
          <span class="edge" />
        </div>
      </div>

      <div class="copy">
        <Show when={props.active}>
          <span class="eyebrow">
            <Show
              when={props.monthsHeld >= 1}
              fallback={<Trans>{name(props.tier)} · your first month</Trans>}
            >
              <Trans>
                {name(props.tier)} · {props.monthsHeld} months
              </Trans>
            </Show>
          </span>
        </Show>
        <h1>Genesis</h1>
        <p class="lead">
          <Trans>
            Wear a mark that grows with you, boost the servers you love, and get coins every month. All while keeping
            Gangio free for everyone.
          </Trans>
        </p>
        <Show when={!props.active}>
          <button class="cta gangio-trial" ref={cta} onClick={props.onCta}>
            <Show when={props.trial} fallback={<Trans>Get Genesis</Trans>}>
              <Trans>Start your free month</Trans>
            </Show>
          </button>
          <span class="fine">
            <Trans>from $3.33 a month · cancel any time</Trans>
          </span>
        </Show>
        {/* what you get, as three plain figures */}
        <dl class="stats">
          <div>
            <dt>2</dt>
            <dd>
              <Trans>server boosts</Trans>
            </dd>
          </div>
          <div>
            <dt>1,000</dt>
            <dd>
              <Trans>coins a month</Trans>
            </dd>
          </div>
          <div>
            <dt>10%</dt>
            <dd>
              <Trans>off the shop</Trans>
            </dd>
          </div>
        </dl>
        {props.children}
      </div>
    </HeroStage>
  );
}

/**
 * A slim bar that stays at the bottom once the main button has scrolled away
 */
export function FloatingBuy(props: { show: boolean; trial: boolean; onClick: () => void }) {
  return (
    <FloatBar data-show={props.show ? "" : undefined} aria-hidden={!props.show}>
      <img src={genesisTierIcon(1)} alt="" />
      <div class="t">
        <strong>Genesis</strong>
        <span>
          <Trans>from $3.33 a month</Trans>
        </span>
      </div>
      <button class="gangio-trial" tabIndex={props.show ? 0 : -1} onClick={props.onClick}>
        <Show when={props.trial} fallback={<Trans>Get Genesis</Trans>}>
          <Trans>Start your free month</Trans>
        </Show>
      </button>
    </FloatBar>
  );
}

/**
 * How you look with Genesis: a chat line, a member list row and a profile card
 */
export function LookPreview(props: { tier: number }) {
  const client = useClient();
  const me = () => client().user;
  const mark = () => genesisTierIcon(props.tier || 1);
  const name = () => me()?.displayName ?? me()?.username ?? "You";

  return (
    <LookGrid ref={reveal}>
      <div class="tile chat" ref={tilt}>
        <span class="label">
          <Trans>In chat</Trans>
        </span>
        <div class="msg">
          <Avatar src={me()?.animatedAvatarURL} size={36} />
          <div>
            <div class="who">
              <strong>{name()}</strong>
              <img class="pop" src={mark()} alt="" />
              <time>
                <Trans>Today at 21:04</Trans>
              </time>
            </div>
            <p>
              <Trans>gg everyone, same time tomorrow?</Trans>
            </p>
          </div>
        </div>
      </div>
      <div class="tile list" ref={tilt}>
        <span class="label">
          <Trans>In the member list</Trans>
        </span>
        <div class="row">
          <Avatar src={me()?.animatedAvatarURL} size={32} />
          <strong>{name()}</strong>
          <img class="pop" src={mark()} alt="" style={{ "animation-delay": "0.15s" }} />
        </div>
        <div class="row ghost">
          <span class="dot" />
          <span class="bar" style={{ width: "46%" }} />
        </div>
        <div class="row ghost">
          <span class="dot" />
          <span class="bar" style={{ width: "34%" }} />
        </div>
      </div>
      <div class="tile card" ref={tilt}>
        <span class="label">
          <Trans>On your profile</Trans>
        </span>
        <div class="banner" />
        <div class="body">
          <Avatar src={me()?.animatedAvatarURL} size={56} />
          <div class="who">
            <strong>{name()}</strong>
            <img class="pop" src={mark()} alt="" style={{ "animation-delay": "0.3s" }} />
          </div>
          <span class="handle">@{me()?.username}</span>
        </div>
      </div>
    </LookGrid>
  );
}

/**
 * The five tiers in a row, filled up to where you are
 */
export function TierLadder(props: { tier: number; monthsHeld: number }) {
  const name = useTierNames();
  const { t } = useLingui();
  const months = (m: number) => (m === 0 ? t`Day one` : m === 12 ? t`12+ months` : t`${m} months`);
  // how far the line is filled: up to the current tier, plus progress toward the next
  const fill = () => {
    if (!props.tier) return 0;
    const next = GENESIS_TIERS[props.tier];
    const cur = GENESIS_TIERS[props.tier - 1];
    const part = next ? Math.min(1, (props.monthsHeld - cur.months) / (next.months - cur.months)) : 0;
    return ((props.tier - 1 + part) / 4) * 100;
  };

  return (
    <Ladder ref={reveal}>
      <div class="line">
        <span class="fill" style={{ width: `${fill()}%` }} />
      </div>
      <For each={GENESIS_TIERS}>
        {(x, i) => (
          <div
            class="step"
            data-reached={props.tier >= x.tier ? "" : undefined}
            data-current={props.tier === x.tier ? "" : undefined}
            style={{ "--tier": x.colour, "transition-delay": `${i() * 90}ms` } as JSX.CSSProperties}
          >
            <span class="icon">
              <img src={genesisTierIcon(x.tier)} alt="" draggable={false} />
            </span>
            <strong>{name(x.tier)}</strong>
            <span class="when">{months(x.months)}</span>
            <Show when={props.tier === x.tier}>
              <span class="you">
                <Trans>You</Trans>
              </span>
            </Show>
          </div>
        )}
      </For>
    </Ladder>
  );
}

/**
 * The perks as big picture tiles
 */
export function PerkShowcase(props: { monthlyCoins: number; boostSlots: number }) {
  const [hover, setHover] = createSignal(1);
  let cycle: number | undefined;
  onMount(() => {
    cycle = setInterval(() => setHover((n) => (n % 5) + 1), 1600) as unknown as number;
  });
  onCleanup(() => clearInterval(cycle));

  return (
    <Bento ref={reveal}>
      <div class="tile big badge" ref={tilt} data-tilt="5">
        <div class="visual">
          <For each={GENESIS_TIERS}>
            {(x) => (
              <img
                src={genesisTierIcon(x.tier)}
                alt=""
                data-on={hover() === x.tier ? "" : undefined}
                draggable={false}
              />
            )}
          </For>
        </div>
        <div class="text">
          <strong>
            <Trans>A mark that grows with you</Trans>
          </strong>
          <span>
            <Trans>
              Next to your name everywhere. It changes colour at 3, 6, 9 and 12 months, so everyone sees how long
              you've been here.
            </Trans>
          </span>
        </div>
      </div>

      <div class="tile boosts" ref={tilt} data-tilt="5">
        <div class="visual">
          <img src="/assets/web/boosted.webp" alt="" />
          <span class="count">×{props.boostSlots}</span>
        </div>
        <div class="text">
          <strong>
            <Trans>{props.boostSlots} server boosts</Trans>
          </strong>
          <span>
            <Trans>Level up any servers you're in. Move them whenever you like.</Trans>
          </span>
        </div>
      </div>

      <div class="tile coins" ref={tilt} data-tilt="5">
        <div class="visual">
          <For each={[0, 1, 2, 3, 4, 5]}>
            {(n) => (
              <span
                class="fall"
                style={{ left: `${12 + n * 15}%`, "animation-delay": `${n * 0.45}s`, "animation-duration": `${2.4 + (n % 3) * 0.4}s` }}
              >
                <GangCoin size={n % 2 ? 22 : 28} />
              </span>
            )}
          </For>
          <span class="amount">{props.monthlyCoins.toLocaleString()}</span>
        </div>
        <div class="text">
          <strong>
            <Trans>Coins every month</Trans>
          </strong>
          <span>
            <Trans>Dropped into your wallet each month for frames, name styles and gifts.</Trans>
          </span>
        </div>
      </div>

      <div class="tile shop" ref={tilt} data-tilt="5">
        <div class="visual">
          <span class="off">−10%</span>
        </div>
        <div class="text">
          <strong>
            <Trans>10% off the Gang Shop</Trans>
          </strong>
          <span>
            <Trans>Every frame, name style and decoration costs less.</Trans>
          </span>
        </div>
      </div>

      <div class="tile soon" ref={tilt} data-tilt="5">
        <div class="list">
          <span>
            <Symbol size={18}>palette</Symbol>
            <Trans>Profile themes</Trans>
          </span>
          <span>
            <Symbol size={18}>switch_account</Symbol>
            <Trans>A different profile in each server</Trans>
          </span>
          <span>
            <Symbol size={18}>campaign</Symbol>
            <Trans>Entrance sounds in voice</Trans>
          </span>
          <span>
            <Symbol size={18}>background_replace</Symbol>
            <Trans>15 custom video backgrounds</Trans>
          </span>
          <span>
            <Symbol size={18}>bookmark</Symbol>
            <Trans>300 saved messages</Trans>
          </span>
          <span>
            <Symbol size={18}>science</Symbol>
            <Trans>Early access to new features</Trans>
          </span>
        </div>
        <div class="text">
          <strong>
            <Trans>Coming soon</Trans>
          </strong>
          <span>
            <Trans>Members get these first, at no extra cost.</Trans>
          </span>
        </div>
      </div>
    </Bento>
  );
}

/**
 * Free next to Genesis
 */
export function CompareTable() {
  const { t } = useLingui();
  const rows = (): [string, string | boolean, string | boolean][] => [
    [t`Voice, video and screen share`, true, true],
    [t`Servers, DMs and friends`, true, true],
    [t`Genesis mark next to your name`, false, true],
    [t`Server boosts`, false, "2"],
    [t`Gang Coins every month`, false, "1,000"],
    [t`Gang Shop discount`, false, "10%"],
    [t`Upload size`, "20 MB", "400 MB"],
    [t`Message length`, t`2,000 characters`, t`4,000 characters`],
    [t`Servers you can join`, "100", "200"],
    [t`Files in one message`, "5", "10"],
    [t`Bots you can own`, "5", "10"],
    [t`Screen share quality`, "1080p 30", "4K 60"],
    [t`Camera quality`, "720p 30", "1080p 60"],
  ];
  const cell = (v: string | boolean) =>
    v === true ? (
      <span class="yes">
        <Symbol size={20} fill>
          check_circle
        </Symbol>
      </span>
    ) : v === false ? (
      <span class="no">—</span>
    ) : (
      <span>{v}</span>
    );

  return (
    <Table ref={reveal}>
      <div class="head">
        <span />
        <span>
          <Trans>Free</Trans>
        </span>
        <span class="g">
          <img src={genesisTierIcon(1)} alt="" />
          Genesis
        </span>
      </div>
      <For each={rows()}>
        {([label, free, gen]) => (
          <div class="row">
            <span class="label">{label}</span>
            <span>{cell(free)}</span>
            <span class="g">{cell(gen)}</span>
          </div>
        )}
      </For>
    </Table>
  );
}

/**
 * Short answers to what people ask before buying
 */
export function GenesisFaq() {
  const { t } = useLingui();
  const [open, setOpen] = createSignal<number>();
  const items = () => [
    [t`Can I cancel any time?`, t`Yes. Cancel from this page and Genesis stays on until the end of the time you paid for. No more payments after that.`],
    [t`How do the tiers work?`, t`Your mark changes colour after 3, 6, 9 and 12 months of Genesis in a row. If your membership ends, the count starts again when you come back.`],
    [t`What happens to my boosts if I stop?`, t`They come off the servers when your membership ends. Put them back on any time after you rejoin.`],
    [t`When do I get my coins?`, t`Right after your first payment, then every month after that. A free month doesn't include coins.`],
    [t`Who handles the payment?`, t`Polar, our merchant of record. They take care of cards, receipts and taxes; we never see your card number.`],
  ];
  return (
    <Faq ref={reveal}>
      <For each={items()}>
        {([q, a], i) => (
          <div class="item" data-open={open() === i() ? "" : undefined}>
            <button onClick={() => setOpen(open() === i() ? undefined : i())}>
              <span>{q}</span>
              <Symbol size={22}>expand_more</Symbol>
            </button>
            <div class="answer">
              <p>{a}</p>
            </div>
          </div>
        )}
      </For>
    </Faq>
  );
}

/* ---------- styles ---------- */

const HeroStage = styled("div", {
  base: {
    "--px": "0",
    "--py": "0",
    position: "relative",
    isolation: "isolate",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    padding: "56px 24px 40px",
    textAlign: "center",
    color: "#fff",

    // the artwork, edge to edge, fading into the page
    "& .art": {
      position: "absolute",
      inset: "0 0 -80px 0",
      zIndex: -1,
      overflow: "hidden",
      maskImage: "linear-gradient(180deg, #000 55%, transparent 100%)",
      pointerEvents: "none",
    },
    "& .art img": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      objectPosition: "50% 35%",
      transform: "translate(calc(var(--px) * -18px), calc(var(--py) * -12px)) scale(1.08)",
      transition: "transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
      animation: "gangioHeroBreath 22s ease-in-out infinite alternate",
    },
    "& .vignette": {
      position: "absolute",
      inset: 0,
      background:
        "radial-gradient(ellipse 60% 70% at 50% 40%, transparent 30%, rgba(5, 4, 20, 0.55) 100%)",
    },

    // the mark in 3D
    "& .scene": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "220px",
      height: "200px",
      perspective: "700px",
      marginBottom: "4px",
    },
    "& .floor": {
      position: "absolute",
      bottom: "10px",
      width: "150px",
      height: "26px",
      borderRadius: "50%",
      background: "var(--tier)",
      opacity: 0.55,
      filter: "blur(22px)",
      animation: "gangioShadowBreath 5s ease-in-out infinite",
    },
    "& .mark": {
      position: "relative",
      width: "136px",
      height: "136px",
      borderRadius: "34px",
      transformStyle: "preserve-3d",
      transform:
        "rotateX(calc(var(--py) * -22deg + 8deg)) rotateY(calc(var(--px) * 26deg - 10deg)) translateZ(0)",
      transition: "transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)",
      boxShadow: "0 30px 60px -18px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(255, 255, 255, 0.08)",
      animation: "gangioBadgePop 0.9s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.1s both",
    },
    "& .mark img": { width: "100%", height: "100%", display: "block", borderRadius: "inherit" },
    // light that slides over the face as it turns
    "& .glare": {
      position: "absolute",
      inset: 0,
      borderRadius: "inherit",
      background:
        "radial-gradient(circle at calc(30% + var(--px) * 60%) calc(20% + var(--py) * 50%), rgba(255,255,255,0.45), transparent 55%)",
      mixBlendMode: "soft-light",
      pointerEvents: "none",
    },
    // a thin lit rim on the top edge
    "& .edge": {
      position: "absolute",
      inset: 0,
      borderRadius: "inherit",
      boxShadow: "inset 0 1.5px 0 rgba(255, 255, 255, 0.45), inset 0 -10px 24px rgba(0, 0, 0, 0.18)",
      pointerEvents: "none",
    },

    "& .copy": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "14px",
      maxWidth: "640px",
      filter: "drop-shadow(0 2px 10px rgba(5, 4, 20, 0.6))",
    },
    "& .copy > *": { animation: "gangioRise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) backwards" },
    "& .copy > :nth-child(2)": { animationDelay: "0.08s" },
    "& .copy > :nth-child(3)": { animationDelay: "0.16s" },
    "& .copy > :nth-child(4)": { animationDelay: "0.24s" },
    "& .copy > :nth-child(5)": { animationDelay: "0.32s" },
    "& .copy > :nth-child(n+6)": { animationDelay: "0.4s" },

    "& .eyebrow": {
      fontSize: "12px",
      fontWeight: 700,
      letterSpacing: "0.14em",
      textTransform: "uppercase",
      color: "rgba(255, 255, 255, 0.66)",
    },
    "& h1": {
      margin: "2px 0 6px",
      fontFamily: "\"Boldonse\", var(--fonts-primary, sans-serif)",
      fontSize: "clamp(40px, 7.2vw, 78px)",
      fontWeight: 400,
      // the face has tall built-in line metrics
      lineHeight: 1.25,
      letterSpacing: "0.01em",
      textTransform: "uppercase",
    },
    "& .lead": { margin: 0, maxWidth: "520px", fontSize: "16px", lineHeight: 1.55, color: "rgba(255, 255, 255, 0.82)" },

    "& .cta": {
      marginTop: "6px",
      height: "50px",
      padding: "0 30px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "16px",
      fontWeight: 800,
      color: "#140f2e",
      background: "#fff",
      transition: "transform 0.15s, background 0.15s",
      _hover: { background: "#ece8ff" },
      _active: { transform: "scale(0.97)" },
    },
    "& .fine": { fontSize: "13px", fontWeight: 600, color: "rgba(255, 255, 255, 0.62)" },
    // three figures split by thin rules: no chips
    "& .stats": {
      display: "flex",
      margin: "18px 0 0",
      padding: "16px 0 0",
      borderTop: "1px solid rgba(255, 255, 255, 0.14)",
    },
    "& .stats > div": { padding: "0 26px", display: "flex", flexDirection: "column", gap: "4px" },
    "& .stats > div + div": { borderLeft: "1px solid rgba(255, 255, 255, 0.14)" },
    "& .stats dt": { fontSize: "22px", fontWeight: 800, letterSpacing: "-0.01em", fontVariantNumeric: "tabular-nums" },
    "& .stats dd": { margin: 0, fontSize: "12.5px", fontWeight: 600, color: "rgba(255, 255, 255, 0.62)" },
    "@media (max-width: 560px)": { "& .stats > div": { padding: "0 14px" } },
    // test mode / payments soon: a quiet line, not a badge
    "& .pill": { fontSize: "12.5px", fontWeight: 600, color: "rgba(255, 255, 255, 0.5)" },
    "@media (prefers-reduced-motion: reduce)": {
      "& *": { animation: "none !important" },
    },
  },
});

const FloatBar = styled("div", {
  base: {
    position: "sticky",
    bottom: "18px",
    zIndex: 5,
    alignSelf: "center",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "8px 8px 8px 10px",
    borderRadius: "18px",
    background: "color-mix(in srgb, var(--md-sys-color-surface-container-high) 78%, transparent)",
    backdropFilter: "blur(18px) saturate(1.4)",
    boxShadow: "0 18px 40px -12px rgba(0, 0, 0, 0.7), inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
    opacity: 0,
    transform: "translateY(24px) scale(0.96)",
    pointerEvents: "none",
    transition: "opacity 0.25s, transform 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.2)",
    "&[data-show]": { opacity: 1, transform: "none", pointerEvents: "auto" },
    "& img": { width: "36px", height: "36px", borderRadius: "10px" },
    "& .t": { display: "flex", flexDirection: "column", textAlign: "left", marginRight: "8px" },
    "& .t strong": { fontFamily: "\"Boldonse\", var(--fonts-primary, sans-serif)", fontSize: "12px", fontWeight: 400, lineHeight: 1.6, textTransform: "uppercase" },
    "& .t span": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      height: "40px",
      padding: "0 18px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      color: "#fff",
      background: "#7C5CFF",
      transition: "filter 0.15s, transform 0.15s",
      _hover: { filter: "brightness(1.1)" },
      _active: { transform: "scale(0.97)" },
    },
  },
});

const LookGrid = styled("div", {
  base: {
    "&[data-reveal]": {
      opacity: 0,
      transform: "translateY(24px)",
      transition: "opacity 0.6s cubic-bezier(0.2, 0.8, 0.2, 1), transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
    },
    "&[data-in]": { opacity: 1, transform: "none" },
    display: "grid",
    gridTemplateColumns: "1.3fr 1fr 0.9fr",
    gap: "12px",
    "@media (max-width: 760px)": { gridTemplateColumns: "1fr" },
    "& .tile": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      padding: "16px",
      overflow: "hidden",
      borderRadius: "18px",
      background: "linear-gradient(180deg, color-mix(in srgb, var(--md-sys-color-surface-container-high) 92%, transparent), color-mix(in srgb, var(--md-sys-color-surface-container) 70%, transparent))",
      backdropFilter: "blur(16px)",
      boxShadow: "0 22px 44px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
      transform: "perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
      transition: "transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.25s",
    },
    "& .label": {
      fontSize: "11.5px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
    },
    "& .pop": {
      width: "18px",
      height: "18px",
      borderRadius: "25%",
      transform: "scale(0)",
    },
    "&[data-in] .pop": { animation: "gangioBadgePop 0.6s cubic-bezier(0.2, 0.9, 0.3, 1.3) 0.4s both" },
    "& .msg": { display: "flex", gap: "12px" },
    "& .who": { display: "flex", alignItems: "center", gap: "6px" },
    "& .who strong": { fontSize: "15px", fontWeight: 800 },
    "& time": { marginLeft: "4px", fontSize: "11.5px", color: "var(--md-sys-color-outline)" },
    "& .msg p": { margin: "3px 0 0", fontSize: "14.5px" },
    "& .row": { display: "flex", alignItems: "center", gap: "10px", padding: "6px 8px", borderRadius: "10px" },
    "& .row:first-of-type": { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)" },
    "& .row strong": { fontSize: "14px", fontWeight: 700 },
    "& .ghost .dot": { width: "32px", height: "32px", borderRadius: "50%", background: "var(--md-sys-color-surface-container-highest)" },
    "& .ghost .bar": { height: "10px", borderRadius: "5px", background: "var(--md-sys-color-surface-container-highest)" },
    "& .card": { padding: 0, gap: 0 },
    "& .card .label": { position: "absolute", top: "12px", left: "14px", zIndex: 1, color: "rgba(255,255,255,0.85)" },
    "& .banner": { height: "64px", background: "#7C5CFF" },
    "& .card .body": { display: "flex", flexDirection: "column", gap: "4px", padding: "0 16px 16px", marginTop: "-28px" },
    "& .handle": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Ladder = styled("div", {
  base: {
    "&[data-reveal]": {
      opacity: 0,
      transform: "translateY(24px)",
      transition: "opacity 0.6s cubic-bezier(0.2, 0.8, 0.2, 1), transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
    },
    "&[data-in]": { opacity: 1, transform: "none" },
    position: "relative",
    display: "grid",
    gridTemplateColumns: "repeat(5, 1fr)",
    gap: "6px",
    padding: "26px 18px 22px",
    borderRadius: "20px",
    background: "linear-gradient(180deg, color-mix(in srgb, var(--md-sys-color-surface-container-high) 90%, transparent), color-mix(in srgb, var(--md-sys-color-surface-container) 65%, transparent))",
    backdropFilter: "blur(16px)",
    boxShadow: "0 22px 44px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07)",
    "& .line": {
      position: "absolute",
      top: "56px",
      left: "10%",
      right: "10%",
      height: "4px",
      borderRadius: "2px",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .fill": {
      display: "block",
      height: "100%",
      borderRadius: "2px",
      background: "#10b981",
      transformOrigin: "left",
      transform: "scaleX(0)",
      transition: "transform 1.2s cubic-bezier(0.2, 0.8, 0.2, 1) 0.3s",
    },
    "&[data-in] .fill": { transform: "scaleX(1)" },
    "& .step": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      textAlign: "center",
      opacity: 0,
      transform: "translateY(12px)",
      transition: "opacity 0.5s, transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)",
    },
    "&[data-in] .step": { opacity: 1, transform: "none" },
    "& .icon": {
      display: "grid",
      placeItems: "center",
      width: "60px",
      height: "60px",
      borderRadius: "18px",
      background: "var(--md-sys-color-surface-container)",
      transition: "transform 0.25s cubic-bezier(0.2, 0.9, 0.3, 1.3)",
    },
    "& .icon img": { width: "52px", height: "52px", borderRadius: "14px", filter: "grayscale(0.85) brightness(0.7)", transition: "filter 0.3s" },
    "& .step[data-reached] .icon img": { filter: "none" },
    "& .step:hover .icon": { transform: "scale(1.12) rotate(-4deg)" },
    "& .step:hover .icon img": { filter: "none" },
    "& .step[data-current] .icon": { boxShadow: "0 0 0 3px var(--tier)" },
    "& strong": { fontSize: "14px", fontWeight: 800 },
    "& .step[data-reached] strong": { color: "var(--tier)" },
    "& .when": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .you": {
      position: "absolute",
      top: "-14px",
      padding: "1px 8px",
      borderRadius: "999px",
      fontSize: "10.5px",
      fontWeight: 900,
      textTransform: "uppercase",
      color: "#fff",
      background: "var(--tier)",
    },
  },
});

const Bento = styled("div", {
  base: {
    "&[data-reveal]": {
      opacity: 0,
      transform: "translateY(24px)",
      transition: "opacity 0.6s cubic-bezier(0.2, 0.8, 0.2, 1), transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
    },
    "&[data-in]": { opacity: 1, transform: "none" },
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gridAutoRows: "minmax(200px, auto)",
    gap: "12px",
    "@media (max-width: 760px)": { gridTemplateColumns: "1fr" },
    "& .tile": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      gap: "14px",
      padding: "18px",
      overflow: "hidden",
      borderRadius: "20px",
      background: "linear-gradient(180deg, color-mix(in srgb, var(--md-sys-color-surface-container-high) 92%, transparent), color-mix(in srgb, var(--md-sys-color-surface-container) 70%, transparent))",
      backdropFilter: "blur(16px)",
      boxShadow: "0 22px 44px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
      transform: "perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
      transition: "transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.25s",
      // a soft light that follows the pointer
      "&::before": {
        content: '""',
        position: "absolute",
        inset: 0,
        borderRadius: "inherit",
        background: "radial-gradient(circle at var(--gx, 50%) var(--gy, 0%), rgba(255, 255, 255, 0.08), transparent 55%)",
        opacity: 0,
        transition: "opacity 0.25s",
        pointerEvents: "none",
      },
      "&:hover::before": { opacity: 1 },
    },
    "& .big": { gridColumn: "span 2", "@media (max-width: 760px)": { gridColumn: "auto" } },
    "& .visual": { position: "relative", flex: 1, display: "grid", placeItems: "center", minHeight: "110px" },
    "& .text": { display: "flex", flexDirection: "column", gap: "4px" },
    "& .text strong": { fontSize: "16px", fontWeight: 800 },
    "& .text span": { fontSize: "13.5px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },

    "& .badge .visual": { display: "flex", alignItems: "center", justifyContent: "center", gap: "16px" },
    "& .badge .visual img": {
      width: "64px",
      height: "64px",
      borderRadius: "17px",
      opacity: 0.45,
      transform: "scale(0.85)",
      transition: "transform 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.4), opacity 0.3s",
    },
    "& .badge .visual img[data-on]": { opacity: 1, transform: "scale(1.2) translateY(-6px)" },

    "& .boosts .visual img": { width: "96px", height: "96px", objectFit: "contain", transition: "transform 0.4s" },
    "& .boosts:hover .visual img": { transform: "rotate(-8deg) scale(1.08)" },
    "& .count": {
      position: "absolute",
      right: "18%",
      bottom: "8px",
      fontSize: "30px",
      fontWeight: 900,
      color: "#10b981",
    },

    "& .coins .visual": { overflow: "hidden" },
    "& .fall": { position: "absolute", top: 0, animation: "gangioCoinFall 2.6s linear infinite" },
    "& .amount": { position: "relative", fontSize: "40px", fontWeight: 900, letterSpacing: "-0.03em" },

    "& .off": {
      fontSize: "56px",
      fontWeight: 900,
      letterSpacing: "-0.04em",
      color: "var(--md-sys-color-primary)",
      transition: "transform 0.35s cubic-bezier(0.2, 0.9, 0.3, 1.4)",
    },
    "& .shop:hover .off": { transform: "scale(1.12) rotate(-6deg)" },

    "& .soon": { gridColumn: "span 2", "@media (max-width: 760px)": { gridColumn: "auto" } },
    "& .soon .list": { display: "flex", flexWrap: "wrap", gap: "8px" },
    "& .soon .list span": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "10px 14px",
      borderRadius: "12px",
      fontSize: "14px",
      fontWeight: 700,
      background: "var(--md-sys-color-surface-container-high)",
    },
    "@media (prefers-reduced-motion: reduce)": { "& .fall": { display: "none" } },
  },
});

const Table = styled("div", {
  base: {
    "&[data-reveal]": {
      opacity: 0,
      transform: "translateY(24px)",
      transition: "opacity 0.6s cubic-bezier(0.2, 0.8, 0.2, 1), transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
    },
    "&[data-in]": { opacity: 1, transform: "none" },
    overflow: "hidden",
    borderRadius: "22px",
    border: "1px solid rgba(255, 255, 255, 0.08)",
    background: "linear-gradient(180deg, rgba(24, 21, 36, 0.92), rgba(16, 14, 24, 0.96))",
    backdropFilter: "blur(16px)",
    boxShadow: "0 26px 60px -22px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.07)",
    "& .head, & .row": { display: "grid", gridTemplateColumns: "1.6fr 1fr 1.05fr", alignItems: "stretch" },
    "& .head > span, & .row > span": {
      display: "flex",
      alignItems: "center",
      padding: "14px 20px",
    },
    "& .head": {
      fontSize: "13px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface-variant)",
      borderBottom: "1px solid rgba(255, 255, 255, 0.07)",
    },
    "& .head > span": { paddingBlock: "18px" },
    "& .head .g": {
      gap: "8px",
      color: "#fff",
      fontSize: "14.5px",
      background: "linear-gradient(180deg, rgba(124, 92, 255, 0.28) 0%, rgba(168, 85, 247, 0.14) 100%)",
      borderLeft: "1px solid rgba(168, 85, 247, 0.35)",
      boxShadow: "inset 0 2px 0 rgba(192, 132, 252, 0.65)",
    },
    "& .head img": { width: "24px", height: "24px", borderRadius: "6px", filter: "drop-shadow(0 2px 8px rgba(168, 85, 247, 0.5))" },
    "& .row": {
      fontSize: "14px",
      borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
      transition: "background 0.15s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 3%, transparent)" },
    },
    "& .row > span": { paddingBlock: "13px" },
    "& .label": { fontWeight: 600 },
    "& .g": {
      fontWeight: 800,
      color: "#f5f3ff",
      background: "linear-gradient(90deg, rgba(124, 92, 255, 0.11), rgba(168, 85, 247, 0.07))",
      borderLeft: "1px solid rgba(168, 85, 247, 0.22)",
    },
    "& .yes": { display: "inline-flex", color: "#10b981" },
    "& .g .yes": { color: "#c084fc", filter: "drop-shadow(0 0 8px rgba(192, 132, 252, 0.45))" },
    "& .no": { color: "var(--md-sys-color-outline)" },
  },
});

const Faq = styled("div", {
  base: {
    "&[data-reveal]": {
      opacity: 0,
      transform: "translateY(24px)",
      transition: "opacity 0.6s cubic-bezier(0.2, 0.8, 0.2, 1), transform 0.6s cubic-bezier(0.2, 0.8, 0.2, 1)",
    },
    "&[data-in]": { opacity: 1, transform: "none" },
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& .item": {
      overflow: "hidden",
      borderRadius: "14px",
      background: "color-mix(in srgb, var(--md-sys-color-surface-container) 80%, transparent)",
      backdropFilter: "blur(14px)",
      boxShadow: "inset 0 1px 0 rgba(255, 255, 255, 0.05)",
      transition: "background 0.2s",
    },
    "& .item[data-open]": { background: "color-mix(in srgb, var(--md-sys-color-surface-container-high) 90%, transparent)" },
    "& button": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
      width: "100%",
      padding: "16px 18px",
      border: "none",
      textAlign: "left",
      fontSize: "15px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
    },
    "& button svg, & button span:last-child": { transition: "transform 0.25s" },
    "& .item[data-open] button > :last-child": { transform: "rotate(180deg)" },
    "& .answer": { display: "grid", gridTemplateRows: "0fr", transition: "grid-template-rows 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)" },
    "& .item[data-open] .answer": { gridTemplateRows: "1fr" },
    "& .answer p": {
      overflow: "hidden",
      margin: 0,
      padding: "0 18px",
      fontSize: "14px",
      lineHeight: 1.55,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .item[data-open] .answer p": { paddingBottom: "16px" },
  },
});

/**
 * Your Genesis boosts, read only: where each one went, or that it's ready.
 * You use them from a server's Boost page, like any other boost
 */
export function BoostSlots(props: { slots: (string | null)[] }) {
  const client = useClient();
  const server = (id: string | null) => (id ? client().servers.get(id) : undefined);

  return (
    <Slots>
      <For each={props.slots}>
        {(id) => (
          <div class="slot" data-on={id ? "" : undefined}>
            <span class="icon">
              <Show
                when={server(id)}
                fallback={<img src="/assets/web/boosted.webp" alt="" draggable={false} />}
              >
                {(s) => (
                  <Show when={s().animatedIconURL} fallback={<b>{s().name.slice(0, 1)}</b>}>
                    <img src={s().animatedIconURL} alt="" />
                  </Show>
                )}
              </Show>
            </span>
            <div class="text">
              <Show
                when={id}
                fallback={
                  <>
                    <strong>
                      <Trans>Ready to use</Trans>
                    </strong>
                    <span>
                      <Trans>Open a server's settings, go to Boost and use it there.</Trans>
                    </span>
                  </>
                }
              >
                <strong>{server(id)?.name ?? <Trans>A server you left</Trans>}</strong>
                <span>
                  <Show when={serverBoostLevel(id!)} fallback={<Trans>Boosting</Trans>}>
                    {(lvl) => <Trans>Boosting · Level {lvl()}</Trans>}
                  </Show>
                </span>
              </Show>
            </div>
          </div>
        )}
      </For>
    </Slots>
  );
}

const Slots = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: "10px",
    "& .slot": {
      display: "flex",
      alignItems: "center",
      gap: "14px",
      padding: "14px 16px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    },
    "& .icon": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "44px",
      height: "44px",
      overflow: "hidden",
      borderRadius: "12px",
      fontWeight: 800,
      fontSize: "18px",
      background: "var(--md-sys-color-surface-container-highest)",
      "& img": { width: "100%", height: "100%", objectFit: "cover" },
    },
    "& .slot:not([data-on]) .icon img": { width: "28px", height: "28px", objectFit: "contain" },
    "& .text": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& strong": { fontSize: "15px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .slot[data-on] .text span": { color: "#10b981", fontWeight: 600 },
  },
});
