import { For, JSX, Show, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { GENESIS_TIERS, genesisTierIcon } from "@revolt/app/interface/GenesisIcon";
import { useClient } from "@revolt/client";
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

// fixed star field, so it doesn't jump between renders
const STARS = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 37.7) % 100,
  y: (i * 61.3 + 13) % 100,
  s: 1.5 + ((i * 7) % 3),
  d: (i * 0.37) % 4,
}));

/**
 * The top of the page: the Genesis mark floating in light, the other tiers
 * circling it, and the main buttons.
 */
export function GenesisHero(props: {
  tier: number;
  active: boolean;
  monthsHeld: number;
  trial: boolean;
  onCta: () => void;
  children?: JSX.Element;
}) {
  const name = useTierNames();
  const centre = () => (props.active ? props.tier || 1 : 1);
  const orbit = () => GENESIS_TIERS.filter((x) => x.tier !== centre());

  return (
    <HeroStage>
      {/* artwork */}
      <div class="art" aria-hidden="true">
        <span class="blob" style={{ background: "#7C5CFF", left: "8%", top: "10%" }} />
        <span class="blob" style={{ background: "#F0407F", right: "6%", top: "30%", "animation-delay": "-6s" }} />
        <span class="blob" style={{ background: "#4F6BFF", left: "40%", bottom: "-20%", "animation-delay": "-12s" }} />
        <For each={STARS}>
          {(s) => (
            <i
              class="star"
              style={{
                left: `${s.x}%`,
                top: `${s.y}%`,
                width: `${s.s}px`,
                height: `${s.s}px`,
                "animation-delay": `${s.d}s`,
              }}
            />
          )}
        </For>
      </div>

      <div class="copy">
        <Show
          when={props.active}
          fallback={
            <span class="eyebrow">
              <Trans>Gangio membership</Trans>
            </span>
          }
        >
          <span class="eyebrow on">
            <i />
            <Trans>
              You're {name(props.tier)} · {props.monthsHeld} months
            </Trans>
          </span>
        </Show>
        <h1>Genesis</h1>
        <p>
          <Trans>
            Wear a mark that grows with you, boost the servers you love, and get coins every month. All while keeping
            Gangio free for everyone.
          </Trans>
        </p>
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
        <Show when={!props.active}>
          <div class="ctas">
            <button class="cta" onClick={props.onCta}>
              <span class="shine" />
              <Show when={props.trial} fallback={<Trans>Get Genesis</Trans>}>
                <Trans>Start your free month</Trans>
              </Show>
            </button>
            <span class="from">
              <Trans>from $3.33 a month</Trans>
            </span>
          </div>
        </Show>
        {props.children}
      </div>

      <div class="mark">
        <div class="ring">
          <For each={orbit()}>
            {(x, i) => (
              <span class="sat" style={{ transform: `rotate(${i() * 90 + 45}deg) translateY(-150px)` }}>
                <span class="up" style={{ transform: `rotate(${-(i() * 90 + 45)}deg)` }}>
                  <img src={genesisTierIcon(x.tier)} alt="" draggable={false} />
                </span>
              </span>
            )}
          </For>
        </div>
        <span class="track" />
        <div class="main">
          <img src={genesisTierIcon(centre())} alt="" draggable={false} />
          <span class="gleam" />
        </div>
      </div>
    </HeroStage>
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
      <div class="tile chat">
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
      <div class="tile list">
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
      <div class="tile card">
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
      <div class="tile big badge">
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

      <div class="tile boosts">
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

      <div class="tile coins">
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

      <div class="tile shop">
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

      <div class="tile soon">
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
      <Symbol size={20} class="yes">
        check_circle
      </Symbol>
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
    position: "relative",
    display: "grid",
    gridTemplateColumns: "1.15fr 1fr",
    alignItems: "center",
    gap: "12px",
    minHeight: "400px",
    padding: "44px 44px 40px",
    overflow: "hidden",
    borderRadius: "24px",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "@media (max-width: 760px)": { gridTemplateColumns: "1fr", padding: "32px 22px", textAlign: "center" },

    // artwork layer
    "& .art": { position: "absolute", inset: 0, pointerEvents: "none" },
    "& .blob": {
      position: "absolute",
      width: "340px",
      height: "340px",
      borderRadius: "50%",
      opacity: 0.22,
      filter: "blur(70px)",
      animation: "gangioBlob 18s ease-in-out infinite",
    },
    "& .star": {
      position: "absolute",
      borderRadius: "50%",
      background: "#fff",
      animation: "gangioTwinkle 3.2s ease-in-out infinite",
    },

    "& .copy": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "14px",
      animation: "gangioRise 0.7s cubic-bezier(0.2, 0.8, 0.2, 1) both",
      "@media (max-width: 760px)": { alignItems: "center", order: 2 },
    },
    "& .eyebrow": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "5px 12px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    },
    "& .eyebrow.on": { color: "#10b981", background: "color-mix(in srgb, #10b981 14%, transparent)" },
    "& .eyebrow i": { width: "7px", height: "7px", borderRadius: "50%", background: "#10b981" },
    "& h1": {
      margin: 0,
      fontSize: "64px",
      fontWeight: 900,
      lineHeight: 0.95,
      letterSpacing: "-0.04em",
      "@media (max-width: 760px)": { fontSize: "48px" },
    },
    "& p": { margin: 0, maxWidth: "440px", fontSize: "15.5px", lineHeight: 1.55, color: "var(--md-sys-color-on-surface-variant)" },
    "& .chips": { display: "flex", flexWrap: "wrap", gap: "8px", "@media (max-width: 760px)": { justifyContent: "center" } },
    "& .chips span": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "7px 12px",
      borderRadius: "10px",
      fontSize: "13px",
      fontWeight: 700,
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    },
    "& .ctas": { display: "flex", alignItems: "center", gap: "14px", marginTop: "6px" },
    "& .cta": {
      position: "relative",
      overflow: "hidden",
      height: "52px",
      padding: "0 26px",
      border: "none",
      borderRadius: "14px",
      fontSize: "16px",
      fontWeight: 800,
      color: "#fff",
      background: "#7C5CFF",
      transition: "transform 0.15s, filter 0.15s",
      _hover: { filter: "brightness(1.1)", transform: "translateY(-2px)" },
      _active: { transform: "scale(0.97)" },
    },
    "& .cta .shine": {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      width: "40%",
      background: "rgba(255,255,255,0.28)",
      animation: "gangioShine 3.5s ease-in-out infinite",
    },
    "& .from": { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },

    // the mark and its orbit
    "& .mark": {
      position: "relative",
      justifySelf: "center",
      width: "340px",
      height: "340px",
      display: "grid",
      placeItems: "center",
      "@media (max-width: 760px)": { order: 1, transform: "scale(0.8)", margin: "-30px 0" },
    },
    "& .track": {
      position: "absolute",
      width: "300px",
      height: "300px",
      borderRadius: "50%",
      border: "1px dashed color-mix(in srgb, var(--md-sys-color-on-surface) 14%, transparent)",
    },
    "& .ring": {
      position: "absolute",
      inset: 0,
      animation: "gangioOrbit 40s linear infinite",
    },
    "& .sat": { position: "absolute", left: "50%", top: "50%", width: 0, height: 0 },
    "& .up": { position: "absolute", left: 0, top: 0, width: 0, height: 0 },
    "& .sat img": {
      position: "absolute",
      width: "46px",
      height: "46px",
      borderRadius: "12px",
      boxShadow: "0 8px 20px rgba(0,0,0,0.35)",
      animation: "gangioCounter 40s linear infinite",
    },
    "& .main": {
      position: "relative",
      width: "150px",
      height: "150px",
      overflow: "hidden",
      borderRadius: "38px",
      boxShadow: "0 24px 60px rgba(0,0,0,0.45)",
      animation:
        "gangioBadgePop 0.9s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.1s both, gangioFloat 5s ease-in-out 1s infinite",
    },
    "& .main img": { width: "100%", height: "100%", display: "block" },
    "& .gleam": {
      position: "absolute",
      top: 0,
      bottom: 0,
      left: 0,
      width: "35%",
      background: "rgba(255,255,255,0.22)",
      animation: "gangioShine 5s ease-in-out 1.5s infinite",
    },

    "@media (prefers-reduced-motion: reduce)": {
      "& *": { animation: "none !important" },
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
      background: "var(--md-sys-color-surface-container)",
      transition: "transform 0.2s cubic-bezier(0.2, 0.8, 0.2, 1)",
      _hover: { transform: "translateY(-3px)" },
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
    background: "var(--md-sys-color-surface-container)",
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
      background: "var(--md-sys-color-surface-container)",
      transition: "transform 0.25s cubic-bezier(0.2, 0.8, 0.2, 1), box-shadow 0.25s",
      _hover: {
        transform: "translateY(-4px)",
        boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)",
      },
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
    background: "var(--md-sys-color-surface-container)",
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
    "& .yes": { color: "#10b981" },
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
    "& .item": { overflow: "hidden", borderRadius: "14px", background: "var(--md-sys-color-surface-container)" },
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
