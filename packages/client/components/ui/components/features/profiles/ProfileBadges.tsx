import {streamSeconds} from "@revolt/common/lib/streamTime";
import { giftIcon, giftLevels, giftNames, useProfileDetails } from "@revolt/common/lib/ProfileDetails";
import { privateProfileFor } from "@revolt/common/lib/gangio";
import {streamTier,streamArt,tiers,streamDuration,streamText} from "@revolt/common/lib/StreamBadge";
import { useTime } from "@revolt/i18n";
import { BiSolidShield } from "solid-icons/bi";
import { Index, Show, createEffect, createMemo, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { User, UserBadges } from "stoat.js";
import { styled } from "styled-system/jsx";

import badgeJoke1 from "../../../../../public/assets/badges/amog.svg";
import badgeJoke2 from "../../../../../public/assets/badges/amorbus.svg";
import badgeDeveloper from "../../../../../public/assets/badges/developer.svg";
import badgeEarlyAdopter from "../../../../../public/assets/badges/early_adopter.svg";
import badgeFounder from "../../../../../public/assets/badges/founder.svg";
import badgeGangio from "../../../../../public/assets/badges/member_since.svg";
import badgeModeration from "../../../../../public/assets/badges/moderation.svg";
import badgePaw from "../../../../../public/assets/badges/paw.svg";
import badgeRaccoon from "../../../../../public/assets/badges/raccoon.svg";
import badgeSupporter from "../../../../../public/assets/badges/supporter.svg";
import badgeTranslator from "../../../../../public/assets/badges/translator.svg";
import { boosterFilter, boosterFor } from "@revolt/common/lib/gangio";
import { genesisTierIcon, useGenesisTier, useGenesisTierName } from "@revolt/app/interface/GenesisIcon";

import { useModals } from "@revolt/modal";
import type { BadgeInfo } from "@revolt/modal/modals/Badges";

import { Text } from "../../design";

import { ProfileCard } from "./ProfileCard";

interface Badge {
  name: string;
  translations?: Record<string, string>;
  bit: number;
  css_class: string;
  icon_name?: string | null;
  description?: string | null;
  referral_threshold?: number | null;
}

/** The Genesis Member badge bit; drawn from the tier instead */
const GENESIS_BIT = 33554432;

async function fetchBadges(): Promise<Badge[]> {
  try {
    const res = await fetch("/api/badges/public");
    if (res.ok) {
      const data = await res.json();
      return data.badges || [];
    }
  } catch (e) {
    console.error("Failed to load badges:", e);
  }
  return [];
}

/** Public badge definitions (admin panel), shared by the profile row and the editor */
export function useBadgeCatalog() {
  return createResource<Badge[]>(fetchBadges)[0];
}

type DayjsLike = (date: Date | string | number) => { format: (fmt: string) => string };

export interface BadgeBuildContext {
  gifts?: number;
  dayjs: DayjsLike;
  dynamicBadges?: Badge[];
  genesisTier: number;
  tierName: (tier: number) => string;
  locale?: string;
}

/**
 * Every badge a user owns, in the default display order, with what the badge dialog needs
 */
export function buildBadgeItems(user: User, ctx: BadgeBuildContext): BadgeInfo[] {
  const { t } = useLingui();
  const { dayjs, dynamicBadges, genesisTier, tierName } = ctx;
  const list: BadgeInfo[] = [];
  if (privateProfileFor(user)) return list;
  const gifts = ctx.gifts ?? 0;
  const giftLevel = giftLevels.filter(n => n <= gifts).length - 1;
  if (giftLevel >= 0) list.push({
    key: "gifting", src: giftIcon(giftLevel), name: t`Gifting`, gifts,
    label: giftNames[giftLevel], tip: giftNames[giftLevel] + " · " + gifts,
    about: t`Each Gang Shop or Genesis gift counts once when the recipient claims it.`,
  });
  const bits = user.badges;
  // Only override if the dynamic badge actually has an icon to display
  const overridden = new Set<number>();
  for (const badge of dynamicBadges ?? []) {
    if (badge.icon_name) overridden.add(Number(badge.bit));
  }
  const has = (bit: number) => (bits & bit) && !overridden.has(bit);
  const getBadgeName = (badge: Badge) => {
    const locale = ctx.locale ?? "";
    return badge.translations?.[locale] || badge.name;
  };
  const seconds = streamSeconds(user.id);
  const level = streamTier(seconds);
  if (level >= 0) list.push({
    key:"streaming", ...streamArt(level), name:t`Streaming`, label:tiers[level][0],
    tip:tiers[level][0]+" · "+streamDuration(seconds,ctx.locale),
    about:streamText(ctx.locale)[0],
    streamSeconds:seconds,
  });
  const b = boosterFor(user.id);
  if (b) {
    const since = dayjs(b.since).format("MMM D, YYYY");
    const length = b.months < 1 ? t`less than a month` : b.months === 1 ? t`1 month` : t`${b.months} months`;
    list.push({
      key: "booster",
      src: "/assets/web/boost.svg",
      name: t`Server booster`,
      label: t`Boosting for ${length} · since ${since}`,
      tip: t`Boosting for ${length} · since ${since}`,
      about: t`Given to people who boost a community. It climbs while they keep boosting without a break.`,
      months: b.months,
      filter: boosterFilter(b.months),
    });
  }
  list.push({
    key: "gangio",
    src: badgeGangio,
    name: t`Gangio member`,
    label: t`Joined Gangio ${dayjs(user.createdAt).format("MMM D, YYYY")}`,
    tip: t`Joined Gangio ${dayjs(user.createdAt).format("MMM D, YYYY")}`,
    about: t`Everyone on Gangio has this one. It shows when they joined.`,
  });
  const fixed: [number, string, string, string][] = [
    [UserBadges.Founder, badgeFounder, t`Gangio Founder`, t`Started Gangio.`],
    [UserBadges.Developer, badgeDeveloper, t`Gangio Developer`, t`Builds Gangio.`],
    [UserBadges.Supporter, badgeSupporter, t`Donated to Gangio`, t`Supported Gangio with a donation.`],
    [UserBadges.Translator, badgeTranslator, t`Helped translate Gangio`, t`Translated Gangio into another language.`],
    [UserBadges.EarlyAdopter, badgeEarlyAdopter, t`Early adopter`, t`One of the first 1000 people on Gangio.`],
    [UserBadges.PlatformModeration, badgeModeration, t`Platform Moderator`, t`Keeps Gangio safe for everyone.`],
    [UserBadges.ResponsibleDisclosure, "", t`Responsible disclosure`, t`Responsibly disclosed security issues.`],
    [UserBadges.ReservedRelevantJokeBadge1, badgeJoke1, t`irrelevant joke badge 1`, t`irrelevant joke badge 1`],
    [UserBadges.ReservedRelevantJokeBadge2, badgeJoke2, t`irrelevant joke badge 2`, t`irrelevant joke badge 2`],
    [UserBadges.Paw, badgePaw, t`Paw`, "🦊"],
  ];
  for (const [bit, src, name, about] of fixed) {
    if (has(bit)) list.push({ key: `s${bit}`, src, shield: !src, name, label: name, about });
  }
  if (user.id === "01EX2NCWQ0CHS3QJF0FEQS1GR4") {
    list.push({ key: "raccoon", src: badgeRaccoon, name: "🦝", label: "🦝", about: "🦝" });
  }
  // Genesis: the tier mark, first in the row, with its own ladder in the dialog
  if (genesisTier) {
    list.unshift({
      key: "genesis",
      src: genesisTierIcon(genesisTier),
      name: "Genesis",
      label: t`Genesis member · ${tierName(genesisTier)}`,
      tip: t`Genesis member · ${tierName(genesisTier)}`,
      about: t`Given to Genesis members. Its colour deepens the longer they stay without a break.`,
      genesisTier,
    });
  }
  for (const badge of dynamicBadges ?? []) {
    if (!(bits & Number(badge.bit)) || !badge.icon_name) continue;
    if (Number(badge.bit) === GENESIS_BIT) continue;
    const known = fixed.find(([bit]) => bit === Number(badge.bit));
    const mobile = Number(badge.bit) === 16777216;
    list.push({
      key: `d${badge.bit}`,
      // badge files are cached for a year: raise v when a picture is replaced
      src: [1, 3, 5, 10, 25].includes(Number(badge.referral_threshold))
        ? `/referral-stars/${badge.referral_threshold}.svg`
        : `/assets/badges/${badge.icon_name}?v=2`,
      name: getBadgeName(badge),
      label: getBadgeName(badge),
      about: badge.description?.trim()
        ? badge.description.trim()
        : mobile
          ? t`Uses the Gangio app on their phone.`
          : badge.referral_threshold
            ? t`Brought ${badge.referral_threshold} people to Gangio with their invite link.`
            : (known?.[3] ?? t`A special Gangio badge.`),
    });
  }
  return list;
}

/** How a user chose to show their badges: hidden keys and display order */
export interface BadgePrefs {
  hidden: string[];
  order: string[];
}

const [prefs, setPrefs] = createSignal<Record<string, BadgePrefs>>({});
const requested = new Set<string>();

/** Fetch a user's badge settings once */
export function loadBadgePrefs(userId?: string) {
  if (!userId || requested.has(userId)) return;
  requested.add(userId);
  fetch(`/api/badges/public/profile/${encodeURIComponent(userId)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d: Partial<BadgePrefs> | null) => {
      if (!d) return;
      setPrefs((all) => ({
        ...all,
        [userId]: {
          hidden: Array.isArray(d.hidden) ? d.hidden.filter((k): k is string => typeof k === "string") : [],
          order: Array.isArray(d.order) ? d.order.filter((k): k is string => typeof k === "string") : [],
        },
      }));
    })
    .catch(() => void 0);
}

export function badgePrefsFor(userId?: string): BadgePrefs | undefined {
  return userId ? prefs()[userId] : undefined;
}

function setBadgePrefs(userId: string, next: BadgePrefs) {
  setPrefs((all) => ({ ...all, [userId]: next }));
}

/** Save the badge settings for the signed-in user; fails on a bad response */
export async function saveBadgePrefs(token: string | undefined, userId: string, next: BadgePrefs) {
  const res = await fetch("/api/badges/public/profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, hidden: next.hidden, order: next.order }),
  });
  if (!res.ok) throw new Error("Could not save badge settings");
  setBadgePrefs(userId, next);
}

/** Apply the saved hide/order settings to a list of badge keys */
export function applyBadgePrefs<T extends { key: string }>(list: T[], pref?: BadgePrefs): T[] {
  const hidden = new Set(pref?.hidden ?? []);
  const rank = new Map((pref?.order ?? []).map((key, i) => [key, i]));
  return list
    .filter((item) => !hidden.has(item.key))
    .sort((a, b) => (rank.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.key) ?? Number.MAX_SAFE_INTEGER));
}

export function ProfileBadges(props: { user: User; compact?: boolean; limit?: number; onOpen?: () => void }) {
  const details = useProfileDetails(() => props.user);
  const { i18n, t } = useLingui();
  const dayjs = useTime();
  const dynamicBadges = useBadgeCatalog();

  const { openModal } = useModals();
  const tierOf = useGenesisTier();
  const tierName = useGenesisTierName();

  createEffect(() => loadBadgePrefs(props.user.id));
  const pref = createMemo(() => badgePrefsFor(props.user.id));

  /** Every badge in display order, with what the badge dialog needs */
  const items = createMemo<BadgeInfo[]>(() => {
    const all = buildBadgeItems(props.user, {
      gifts: details()?.gifts,
      dayjs,
      dynamicBadges: dynamicBadges(),
      genesisTier: tierOf(props.user.id),
      tierName,
      locale: i18n().locale,
    });
    return applyBadgePrefs(all, pref());
  });

  const open = (key: string) => {
    const list = items();
    const self = props.user.self;
    const owner = props.user.displayName ?? props.user.username;
    props.onOpen?.();
    // after this click has finished, so closing the card doesn't take the sheet with it
    setTimeout(() => openModal(self ? { type: "badge_settings", selected: key } : { type: "badges", owner, items: list, selected: key }), 0);
  };

  const content = (
    <BadgeRow data-compact={props.compact || undefined} data-limited={props.limit || undefined}>
      {/* Index, not For: the list is rebuilt whenever the user updates, and
          recreating the buttons made an open tooltip flicker */}
      <Index each={props.limit ? items().slice(0, props.limit) : items()}>
        {(item) => (
          <button
            type="button"
            class={item().key === "booster" ? "booster" : undefined}
            aria-label={item().streamSeconds ? item().name+" · "+item().tip : item().name}
            onClick={() => open(item().key)}
            use:floating={{
              tooltip: {
                placement: "top",
                aria: item().name,
                content: () => (
                  <BadgeTip>
                    <b>{item().name}</b>
                    <Show when={(item().tip ?? item().label) !== item().name}>
                      <span>{item().tip ?? item().label}</span>
                    </Show>
                  </BadgeTip>
                ),
              },
            }}
          >
            <Show when={!item().shield} fallback={<BiSolidShield />}>
              <img src={item().src} style={item().filter ? { filter: item().filter } : undefined} />
            </Show>
          </button>
        )}
      </Index>
      <Show when={props.limit && items().length > props.limit}>
        <button type="button" aria-label={t`Badges`} use:floating={{tooltip:{content:t`Badges`}}}
          onClick={() => open(items()[props.limit!]!.key)}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12M10 4v12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
        </button>
      </Show>
    </BadgeRow>
  );

  return (
    <Show when={true}>
      <Show when={props.compact} fallback={
        <ProfileCard>
          <Text class="title" size="large">
            <Trans>Badges</Trans>
          </Text>
          {content}
        </ProfileCard>
      }>
        {content}
      </Show>
    </Show>
  );
}

const BadgeTip = styled("span", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "1px",
    "& b": { fontWeight: 700, lineHeight: 1.3 },
    "& span": {
      fontSize: "0.92em",
      lineHeight: 1.3,
      color: "color-mix(in srgb, var(--md-sys-color-on-surface) 70%, transparent)",
    },
  },
});

const BadgeRow = styled("div", {
  base: {
    gap: "var(--gap-sm)",
    display: "flex",
    flexWrap: "wrap",

    "& button": {
      all: "unset",
      cursor: "pointer",
      display: "flex",
      borderRadius: "6px",
    },
    "&[data-compact]": {
      width: "fit-content", maxWidth: "100%", borderRadius: "10px",
      transition: "background-color .15s, box-shadow .15s",
      "&:is(:hover,:has(:focus-visible))": {
        backgroundColor: "color-mix(in srgb, currentColor 10%, transparent)",
        boxShadow: "0 0 0 3px color-mix(in srgb, currentColor 10%, transparent)",
      },
    },
    "&[data-limited] button": { padding: "4px" },
    // the image grows, not the button, so the hover area stays put
    "& button > *": { transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1)" },
    "& button:hover > *": { transform: "scale(1.18) translateY(-1px)" },
    "& button:active > *": { transform: "scale(0.92)" },
    "& button:focus-visible": { outline: "2px solid var(--md-sys-color-primary)", outlineOffset: "2px" },

    "& img, & svg": {
      width: "18px",
      height: "18px",
      aspectRatio: "1/1",
    },
  },
});
