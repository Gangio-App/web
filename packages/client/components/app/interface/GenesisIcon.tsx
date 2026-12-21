import { Show, createSignal } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { css } from "styled-system/css";

import { useClient } from "@revolt/client";

/** The five Genesis tiers: how long someone has held it without a break */
export const GENESIS_TIERS = [
  { tier: 1, months: 0, colour: "#7C5CFF" },
  { tier: 2, months: 3, colour: "#4F6BFF" },
  { tier: 3, months: 6, colour: "#A63BF0" },
  { tier: 4, months: 9, colour: "#F0407F" },
  { tier: 5, months: 12, colour: "#E8A317" },
] as const;

/** Name of a Genesis tier (1 to 5) */
export function useGenesisTierName() {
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
 * Which Genesis card is open, and where. The card lives in GenesisCard.tsx,
 * mounted once at the app root.
 */
const [openGenesis, setOpenGenesis] = createSignal<{ userId: string; rect: DOMRect }>();
export { openGenesis, setOpenGenesis };

/** The mark for a tier (1 to 5) */
export const genesisTierIcon = (tier: number) =>
  `/assets/badges/genesis-tier-${Math.min(5, Math.max(1, tier || 1))}.svg`;

/** Who has Genesis and on which tier, refreshed every couple of minutes */
const [tiers, setTiers] = createSignal<Record<string, number>>({});
/** The badge bit, for members the list hasn't caught up with yet */
const [genesisBit, setGenesisBit] = createSignal<number>();
let loadedAt = 0;
let loading = false;
function load() {
  if (loading || Date.now() - loadedAt < 120_000) return;
  loading = true;
  Promise.all([
    fetch("/api/billing/public/members")
      .then((r) => r.json())
      .then((d: { users?: string[]; tiers?: Record<string, number> }) => {
        const next: Record<string, number> = {};
        for (const id of d.users ?? []) next[id] = d.tiers?.[id] ?? 1;
        setTiers((old) => ({ ...next, ...fresh(old) }));
      }),
    genesisBit()
      ? null
      : fetch("/api/badges/public")
          .then((r) => r.json())
          .then((d: { badges?: { name: string; bit: number }[] }) => {
            const b = d.badges?.find((x) => x.name === "Genesis Member");
            if (b) setGenesisBit(Number(b.bit));
          }),
  ])
    .catch(() => {})
    .finally(() => {
      loading = false;
      loadedAt = Date.now();
    });
}

/** People we marked locally (your own purchase) stay until the list includes them */
const local = new Set<string>();
const fresh = (old: Record<string, number>) => Object.fromEntries([...local].map((id) => [id, old[id] ?? 1]));

export function markGenesis(userId: string) {
  local.add(userId);
  setTiers((old) => ({ ...old, [userId]: old[userId] ?? 1 }));
}

// Unlike the badge fallback, only current members and fresh activations.
export function useActiveGenesis() {
  const client = useClient();
  load();
  return () => {
    const id = client().user?.id;
    return id && tiers()[id] ? id : undefined;
  };
}

/** Tier (1 to 5) of a user, 0 when they don't have Genesis */
export function useGenesisTier() {
  const client = useClient();
  load();
  return (userId?: string) => {
    if (!userId) return 0;
    const t = tiers()[userId];
    if (t) return t;
    const bit = genesisBit();
    const user = client().users.get(userId);
    return bit && user && (user.badges & bit) !== 0 ? 1 : 0;
  };
}

/**
 * Genesis mark next to a member's name (in chat, the member list and DMs),
 * in the colour of their tier
 */
export function GenesisIcon(props: { userId?: string; size?: number }) {
  const { t } = useLingui();
  const tierOf = useGenesisTier();
  const tier = () => tierOf(props.userId);
  const label = () => {
    switch (tier()) {
      case 5:
        return t`Genesis member · 12+ months`;
      case 4:
        return t`Genesis member · 9+ months`;
      case 3:
        return t`Genesis member · 6+ months`;
      case 2:
        return t`Genesis member · 3+ months`;
      default:
        return t`Genesis member`;
    }
  };

  return (
    <Show when={tier()}>
      <img
        class={`${mark} gangio-genesis-button`}
        src={genesisTierIcon(tier())}
        alt={label()}
        role="button"
        tabIndex={0}
        draggable={false}
        use:floating={{ tooltip: { placement: "top", content: label() } }}
        style={{ width: `${props.size ?? 16}px`, height: `${props.size ?? 16}px` }}
        on:mousedown={(e) => e.stopPropagation()}
        // native listener: the name around us opens the profile on click, and
        // Solid's delegated onClick would run only after that already happened
        on:click={(e) => {
          e.stopPropagation();
          e.preventDefault();
          const userId = props.userId!;
          const rect = e.currentTarget.getBoundingClientRect();
          setOpenGenesis((cur) => (cur?.userId === userId ? undefined : { userId, rect }));
        }}
        on:keydown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          e.stopPropagation();
          setOpenGenesis({ userId: props.userId!, rect: e.currentTarget.getBoundingClientRect() });
        }}
      />
    </Show>
  );
}

const mark = css({
  flexShrink: 0,
  objectFit: "contain",
  verticalAlign: "middle",
  userSelect: "none",
  borderRadius: "25%",
  cursor: "pointer",
  transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1), filter 0.2s",
  _hover: { transform: "scale(1.18) rotate(-6deg)", filter: "brightness(1.12)" },
  _active: { transform: "scale(0.92)" },
});
