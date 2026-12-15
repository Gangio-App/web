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
 * halo. Fades into the page below.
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
            <i />
            <Trans>
              You're {name(props.tier)} · {props.monthsHeld} months
            </Trans>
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
          <span class="halo">
            <span class="glow" aria-hidden="true" />
            <button class="cta" ref={cta} onClick={props.onCta}>
              <Show when={props.trial} fallback={<Trans>Get Genesis</Trans>}>
                <Trans>Start your free month</Trans>
              </Show>
            </button>
          </span>
          <span class="fine">
            <Trans>from $3.33 a month · cancel any time</Trans>
          </span>
        </Show>
        <div class="chips">
          <span>
            <Symbol size={16}>rocket_launch</Symbol>
            <Trans>2 server boosts</Trans>
          </span>
          <span>
            <GangCoin size={16} />
            <Trans>1,000 coins a month</Trans>
          </span>
          <span>
            <Symbol size={16}>sell</Symbol>
            <Trans>10% off the shop</Trans>
          </span>
        </div>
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
      <button tabIndex={props.show ? 0 : -1} onClick={props.onClick}>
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
            <Symbol size={18}>upload_file</Symbol>
            <Trans>500 MB uploads</Trans>
          </span>
          <span>
            <Symbol size={18}>screen_share</Symbol>
            <Trans>1440p 60 fps screen share</Trans>
          </span>
          <span>
            <Symbol size={18}>text_fields</Symbol>
            <Trans>Genesis name styles</Trans>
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
    [t`Upload size`, "20 MB", t`500 MB (soon)`],
    [t`Screen share quality`, "1080p 30", t`1440p 60 (soon)`],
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
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "6px 14px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      background: "rgba(255, 255, 255, 0.1)",
      backdropFilter: "blur(12px)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.14)",
    },
    "& .eyebrow i": { width: "7px", height: "7px", borderRadius: "50%", background: "#10b981" },
    "& h1": {
      margin: 0,
      fontSize: "clamp(44px, 7vw, 76px)",
      fontWeight: 900,
      lineHeight: 0.95,
      letterSpacing: "0.02em",
      textTransform: "uppercase",
    },
    "& .lead": { margin: 0, maxWidth: "520px", fontSize: "16px", lineHeight: 1.55, color: "rgba(255, 255, 255, 0.82)" },

    // white button in a slowly moving coloured halo (blurred strips behind it)
    "& .halo": { position: "relative", isolation: "isolate", display: "inline-flex", marginTop: "8px", borderRadius: "14px" },
    "& .glow": {
      position: "absolute",
      inset: "-10px -18px",
      zIndex: -1,
      overflow: "hidden",
      borderRadius: "inherit",
      opacity: 0.75,
      filter: "blur(18px)",
      pointerEvents: "none",
      transition: "opacity 0.2s, transform 0.2s",
    },
    "& .glow::before, & .glow::after": {
      content: '""',
      position: "absolute",
      left: 0,
      width: "200%",
      height: "50%",
    },
    "& .glow::before": {
      top: 0,
      background:
        "repeating-linear-gradient(90deg, #7C5CFF, #4F6BFF 10%, #A63BF0 20%, #F0407F 30%, #E8A317 40%, #7C5CFF 50%)",
      animation: "gangioHaloLeft 9s linear infinite",
    },
    "& .glow::after": {
      bottom: 0,
      background:
        "repeating-linear-gradient(90deg, #F0407F, #7C5CFF 10%, #10b981 20%, #4F6BFF 30%, #A63BF0 40%, #F0407F 50%)",
      transform: "translateX(-50%)",
      animation: "gangioHaloRight 9s linear infinite",
    },
    "& .halo:hover .glow": { opacity: 0.95, transform: "scale(1.06)" },
    "& .cta": {
      height: "54px",
      padding: "0 32px",
      border: "none",
      borderRadius: "14px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "16.5px",
      fontWeight: 800,
      color: "#140f2e",
      background: "#fff",
      boxShadow: "0 10px 28px -8px rgba(5, 4, 20, 0.8)",
      transition: "transform 0.15s, background 0.15s",
      _hover: { transform: "translateY(-1px)", background: "#f3f0ff" },
      _active: { transform: "scale(0.97)" },
    },
    "& .fine": { fontSize: "13px", fontWeight: 600, color: "rgba(255, 255, 255, 0.7)" },
    "& .chips": { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "8px", marginTop: "10px" },
    "& .chips span": {
      display: "inline-flex",
      alignItems: "center",
      gap: "7px",
      padding: "8px 14px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 700,
      background: "rgba(255, 255, 255, 0.08)",
      backdropFilter: "blur(14px)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.12)",
    },
    "& .pill": {
      alignSelf: "center !important",
      color: "rgba(255, 255, 255, 0.75) !important",
      background: "rgba(255, 255, 255, 0.08) !important",
    },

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
    "& .t strong": { fontSize: "14px", fontWeight: 900, textTransform: "uppercase", letterSpacing: "0.03em" },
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
    borderRadius: "20px",
    background: "color-mix(in srgb, var(--md-sys-color-surface-container) 80%, transparent)",
    backdropFilter: "blur(16px)",
    boxShadow: "0 22px 44px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07)",
    "& .head, & .row": { display: "grid", gridTemplateColumns: "1.6fr 1fr 1fr", alignItems: "center" },
    "& .head": { padding: "14px 18px", fontSize: "13px", fontWeight: 800, color: "var(--md-sys-color-on-surface-variant)" },
    "& .head .g": { display: "inline-flex", alignItems: "center", gap: "8px", color: "var(--md-sys-color-on-surface)" },
    "& .head img": { width: "22px", height: "22px", borderRadius: "6px" },
    "& .row": {
      padding: "12px 18px",
      fontSize: "14px",
      borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
      transition: "background 0.15s",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 3%, transparent)" },
    },
    "& .label": { fontWeight: 600 },
    "& .g": { fontWeight: 700 },
    "& .yes": { display: "inline-flex", color: "#10b981" },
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
 * Your Genesis boosts as big cards: the server you put each one on, with its
 * banner behind, or an empty slot with a picker
 */
export function BoostSlots(props: {
  slots: (string | null)[];
  servers: Server[];
  onSet: (slot: number, server: string | null) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const [picking, setPicking] = createSignal<number>();
  const [query, setQuery] = createSignal("");
  const server = (id: string | null) => (id ? client().servers.get(id) : undefined);
  const list = () => {
    const q = query().trim().toLowerCase();
    return props.servers.filter((s) => !q || s.name.toLowerCase().includes(q));
  };
  const pick = (slot: number, id: string | null) => {
    props.onSet(slot, id);
    setPicking();
    setQuery("");
  };

  return (
    <Slots>
      <For each={props.slots}>
        {(id, i) => (
          <div class="slot" data-on={server(id) ? "" : undefined} ref={tilt} data-tilt="4">
            <Show
              when={server(id)}
              fallback={
                <div class="empty">
                  <span class="rocket">
                    <img src="/assets/web/boosted.webp" alt="" draggable={false} />
                  </span>
                  <strong>
                    <Trans>Boost {i() + 1} is free</Trans>
                  </strong>
                  <span class="hint">
                    <Trans>Put it on a server to help it level up.</Trans>
                  </span>
                  <button class="go" onClick={() => setPicking(i())}>
                    <Symbol size={18}>add</Symbol>
                    <Trans>Pick a server</Trans>
                  </button>
                </div>
              }
            >
              {(s) => (
                <>
                  <div class="bg" style={{ "background-image": s().bannerURL ? `url("${s().bannerURL}")` : undefined }} />
                  <div class="body">
                    <span class="live">
                      <i />
                      <Trans>Boosting</Trans>
                    </span>
                    <div class="who">
                      <span class="icon">
                        <Show when={s().animatedIconURL} fallback={<b>{s().name.slice(0, 1)}</b>}>
                          <img src={s().animatedIconURL} alt="" />
                        </Show>
                      </span>
                      <div>
                        <strong>{s().name}</strong>
                        <span>
                          <Show when={serverBoostLevel(s().id)} fallback={<Trans>Not levelled yet</Trans>}>
                            {(lvl) => <Trans>Level {lvl()}</Trans>}
                          </Show>
                        </span>
                      </div>
                    </div>
                    <div class="actions">
                      <button onClick={() => setPicking(i())}>
                        <Symbol size={17}>swap_horiz</Symbol>
                        <Trans>Move</Trans>
                      </button>
                      <button class="off" onClick={() => pick(i(), null)}>
                        <Trans>Remove</Trans>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </Show>

            {/* the picker slides up over the card */}
            <Show when={picking() === i()}>
              <div class="picker">
                <div class="top">
                  <input
                    placeholder={t`Find a server`}
                    value={query()}
                    onInput={(e) => setQuery(e.currentTarget.value)}
                    ref={(el) => setTimeout(() => el.focus())}
                  />
                  <button class="x" onClick={() => setPicking()} aria-label={t`Close`}>
                    <Symbol size={18}>close</Symbol>
                  </button>
                </div>
                <div class="list">
                  <For each={list()}>
                    {(s) => (
                      <button class="srv" data-current={s.id === id ? "" : undefined} onClick={() => pick(i(), s.id)}>
                        <span class="icon">
                          <Show when={s.animatedIconURL} fallback={<b>{s.name.slice(0, 1)}</b>}>
                            <img src={s.animatedIconURL} alt="" />
                          </Show>
                        </span>
                        <span class="n">{s.name}</span>
                        <Show when={props.slots.includes(s.id)}>
                          <Symbol size={18} fill>
                            rocket_launch
                          </Symbol>
                        </Show>
                      </button>
                    )}
                  </For>
                </div>
              </div>
            </Show>
          </div>
        )}
      </For>
    </Slots>
  );
}

const Slots = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
    gap: "14px",
    "& .slot": {
      position: "relative",
      minHeight: "210px",
      overflow: "hidden",
      borderRadius: "22px",
      background:
        "linear-gradient(180deg, color-mix(in srgb, var(--md-sys-color-surface-container-high) 92%, transparent), color-mix(in srgb, var(--md-sys-color-surface-container) 70%, transparent))",
      backdropFilter: "blur(16px)",
      boxShadow: "0 22px 44px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07)",
      transform: "perspective(900px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))",
      transition: "transform 0.35s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.3s",
    },
    "& .slot[data-on]": {
      boxShadow:
        "0 26px 50px -24px color-mix(in srgb, #10b981 55%, transparent), inset 0 0 0 1px color-mix(in srgb, #10b981 45%, transparent)",
    },

    // empty slot: dashed outline that slowly breathes, rocket floating
    "& .empty": {
      position: "absolute",
      inset: "8px",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      borderRadius: "16px",
      border: "2px dashed color-mix(in srgb, var(--md-sys-color-on-surface) 14%, transparent)",
      textAlign: "center",
      transition: "border-color 0.2s",
    },
    "& .slot:hover .empty": { borderColor: "color-mix(in srgb, #10b981 60%, transparent)" },
    "& .rocket": { display: "grid", placeItems: "center", width: "64px", height: "64px", animation: "gangioFloat 3.5s ease-in-out infinite" },
    "& .rocket img": { width: "56px", height: "56px", filter: "grayscale(0.6) brightness(0.85)", transition: "filter 0.3s" },
    "& .slot:hover .rocket img": { filter: "none" },
    "& .empty strong": { fontSize: "16px", fontWeight: 800 },
    "& .hint": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .go": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      marginTop: "6px",
      height: "38px",
      padding: "0 16px",
      border: "none",
      borderRadius: "11px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      color: "#fff",
      background: "#10b981",
      transition: "transform 0.15s, filter 0.15s",
      _hover: { filter: "brightness(1.08)", transform: "translateY(-1px)" },
    },

    // boosting: the server's banner blurred behind, its icon and name on top
    "& .bg": {
      position: "absolute",
      inset: "-20px",
      backgroundColor: "color-mix(in srgb, #10b981 22%, var(--md-sys-color-surface-container))",
      backgroundSize: "cover",
      backgroundPosition: "center",
      filter: "blur(18px) saturate(1.3) brightness(0.55)",
      transform: "scale(1.05)",
      transition: "transform 0.6s",
    },
    "& .slot:hover .bg": { transform: "scale(1.12)" },
    "& .body": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      gap: "16px",
      height: "100%",
      minHeight: "210px",
      padding: "18px",
      color: "#fff",
    },
    "& .live": {
      alignSelf: "flex-start",
      display: "inline-flex",
      alignItems: "center",
      gap: "7px",
      padding: "5px 11px",
      borderRadius: "999px",
      fontSize: "11.5px",
      fontWeight: 900,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      background: "rgba(16, 185, 129, 0.22)",
      backdropFilter: "blur(10px)",
      boxShadow: "inset 0 0 0 1px rgba(16, 185, 129, 0.5)",
    },
    "& .live i": { width: "7px", height: "7px", borderRadius: "50%", background: "#10b981", animation: "gangioBlink 1.6s ease-in-out infinite" },
    "& .who": { display: "flex", alignItems: "center", gap: "14px" },
    "& .who strong": { display: "block", fontSize: "19px", fontWeight: 900, textShadow: "0 2px 10px rgba(0,0,0,0.5)" },
    "& .who span:not(.icon)": { fontSize: "13px", fontWeight: 600, color: "rgba(255,255,255,0.75)" },
    "& .icon": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "60px",
      height: "60px",
      overflow: "hidden",
      borderRadius: "18px",
      fontSize: "22px",
      fontWeight: 900,
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow: "0 10px 24px -8px rgba(0,0,0,0.7), 0 0 0 2px rgba(255,255,255,0.12)",
    },
    "& .icon img": { width: "100%", height: "100%", objectFit: "cover" },
    "& .actions": { display: "flex", gap: "8px" },
    "& .actions button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "36px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 800,
      color: "#fff",
      background: "rgba(255, 255, 255, 0.14)",
      backdropFilter: "blur(10px)",
      transition: "background 0.15s",
      _hover: { background: "rgba(255, 255, 255, 0.24)" },
    },
    "& .actions .off:hover": { background: "var(--md-sys-color-error)" },

    // server picker over the card
    "& .picker": {
      position: "absolute",
      inset: 0,
      zIndex: 2,
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      padding: "12px",
      background: "color-mix(in srgb, var(--md-sys-color-surface-container-high) 94%, transparent)",
      backdropFilter: "blur(20px)",
      animation: "gangioRise 0.25s cubic-bezier(0.2, 0.8, 0.2, 1) both",
    },
    "& .picker .top": { display: "flex", gap: "8px" },
    "& .picker input": {
      flex: 1,
      minWidth: 0,
      height: "36px",
      padding: "0 12px",
      border: "none",
      borderRadius: "10px",
      outline: "none",
      font: "inherit",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .picker .x": {
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .list": { flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: "2px", maxHeight: "170px" },
    "& .srv": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "6px 8px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      _hover: { background: "color-mix(in srgb, #10b981 18%, transparent)" },
    },
    "& .srv[data-current]": { background: "color-mix(in srgb, #10b981 14%, transparent)" },
    "& .srv .icon": { width: "32px", height: "32px", borderRadius: "10px", fontSize: "14px", boxShadow: "none" },
    "& .srv .n": { flex: 1, minWidth: 0, fontSize: "14px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .srv .material-symbols-outlined": { color: "#10b981" },
    "@media (prefers-reduced-motion: reduce)": { "& .rocket": { animation: "none" } },
  },
});
