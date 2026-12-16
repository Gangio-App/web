import { useTime } from "@revolt/i18n";
import { BiSolidShield } from "solid-icons/bi";
import { Index, Show, createMemo, createResource } from "solid-js";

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

export function ProfileBadges(props: { user: User; compact?: boolean; onOpen?: () => void }) {
  const { t, i18n } = useLingui();
  const dayjs = useTime();
  const [dynamicBadges] = createResource<Badge[]>(fetchBadges);
  
  // Only override if the dynamic badge actually has an icon to display
  const overriddenBits = createMemo(() => {
    const set = new Set<number>();
    const badges = dynamicBadges();
    if (badges) {
      for (const b of badges) {
        if (b.icon_name) {
          set.add(Number(b.bit));
        }
      }
    }
    return set;
  });

  const getBadgeName = (badge: Badge) => {
    const locale = i18n().locale;
    return badge.translations?.[locale] || badge.name;
  };

  const { openModal } = useModals();
  const tierOf = useGenesisTier();
  const tierName = useGenesisTierName();

  /** Every badge in display order, with what the badge dialog needs */
  const items = createMemo<BadgeInfo[]>(() => {
    const list: BadgeInfo[] = [];
    const bits = props.user.badges;
    const has = (bit: number) => (bits & bit) && !overriddenBits().has(bit);
    const b = boosterFor(props.user.id);
    if (b) {
      const since = dayjs(b.since).format("MMM D, YYYY");
      const length = b.months < 1 ? t`less than a month` : b.months === 1 ? t`1 month` : t`${b.months} months`;
      list.push({
        key: "booster",
        src: "/assets/web/boosted.webp",
        name: t`Server booster`,
        label: t`Boosting for ${length} · since ${since}`,
        about: t`Given to people who boost a community. It climbs while they keep boosting without a break.`,
        months: b.months,
        filter: boosterFilter(b.months),
      });
    }
    list.push({
      key: "gangio",
      src: badgeGangio,
      name: t`Gangio member`,
      label: t`Joined Gangio ${dayjs(props.user.createdAt).format("MMM D, YYYY")}`,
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
    if (props.user.id === "01EX2NCWQ0CHS3QJF0FEQS1GR4") {
      list.push({ key: "raccoon", src: badgeRaccoon, name: "🦝", label: "🦝", about: "🦝" });
    }
    // Genesis: the tier mark, first in the row, with its own ladder in the dialog
    const genesis = tierOf(props.user.id);
    if (genesis) {
      list.unshift({
        key: "genesis",
        src: genesisTierIcon(genesis),
        name: "Genesis",
        label: t`Genesis member · ${tierName(genesis)}`,
        about: t`Given to Genesis members. Its colour deepens the longer they stay without a break.`,
        genesisTier: genesis,
      });
    }
    for (const badge of dynamicBadges() ?? []) {
      if (!(bits & Number(badge.bit)) || !badge.icon_name) continue;
      if (Number(badge.bit) === GENESIS_BIT) continue;
      const known = fixed.find(([bit]) => bit === Number(badge.bit));
      const mobile = Number(badge.bit) === 16777216;
      list.push({
        key: `d${badge.bit}`,
        src: `/assets/badges/${badge.icon_name}`,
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
  });

  const open = (key: string) => {
    const list = items();
    const owner = props.user.displayName ?? props.user.username;
    props.onOpen?.();
    // after this click has finished, so closing the card doesn't take the sheet with it
    setTimeout(() => openModal({ type: "badges", owner, items: list, selected: key }), 0);
  };

  const content = (
    <BadgeRow>
      {/* Index, not For: the list is rebuilt whenever the user updates, and
          recreating the buttons made an open tooltip flicker */}
      <Index each={items()}>
        {(item) => (
          <button
            type="button"
            class={item().key === "booster" ? "booster" : undefined}
            aria-label={item().name}
            onClick={() => open(item().key)}
            use:floating={{ tooltip: { placement: "top", content: item().label } }}
          >
            <Show when={!item().shield} fallback={<BiSolidShield />}>
              <img src={item().src} style={item().filter ? { filter: item().filter } : undefined} />
            </Show>
          </button>
        )}
      </Index>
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
