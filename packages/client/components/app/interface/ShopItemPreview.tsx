import { Match, Show, Switch } from "solid-js";

import { styled } from "styled-system/jsx";

import { Nameplate } from "@revolt/app/interface/Nameplate";
import { ProfileEffectOverlay } from "@revolt/app/interface/ProfileEffect";
import { ProfileFrameOverlay } from "@revolt/app/interface/ProfileFrame";
import { VibeEmojis } from "@revolt/app/interface/vibes/VibeEmojis";
import {
  type ShopItem,
  profileEffectOf,
  profileFrameOf,
} from "@revolt/common/lib/gangio";
import { Avatar, StyledName } from "@revolt/ui";

import { RoomItemArt } from "../../../src/interface/ShopRoomItems";

export const RARITY_RGB: Record<string, string> = {
  common: "148, 163, 184",
  rare: "34, 211, 238",
  epic: "167, 139, 250",
  legendary: "251, 191, 36",
  mythic: "255, 104, 210",
};

export interface PreviewUser {
  animatedAvatarURL?: string;
  displayName?: string;
}

const AVATAR_SIZE = { sm: 44, md: 58, lg: 92 } as const;
const ROOM_SIZE = { sm: 54, md: 70, lg: 112 } as const;
const VIBE_SIZE = { sm: 18, md: 24, lg: 36 } as const;

/**
 * Renders a category-accurate live preview for any Gang Shop item
 * across gift pickers, DM gift cards, and gift reveal popups.
 */
export function ShopItemPreview(props: {
  item: ShopItem;
  user?: PreviewUser;
  size?: "sm" | "md" | "lg";
}) {
  const sz = () => props.size ?? "md";
  const displayName = () => props.user?.displayName ?? "gangio";

  return (
    <Switch
      fallback={
        <NameBox data-size={sz()}>
          <StyledName
            style={
              props.item.type === "name_effect"
                ? { effect: props.item.style as never }
                : props.item.type === "name_font"
                  ? { font: props.item.style as never }
                  : { color: props.item.preset?.color ?? props.item.style ?? "#a78bfa" }
            }
          >
            {sz() === "lg" ? displayName() : "Aa"}
          </StyledName>
        </NameBox>
      }
    >
      <Match when={props.item.type === "frame"}>
        <Avatar
          size={AVATAR_SIZE[sz()]}
          src={props.user?.animatedAvatarURL}
          fallback={displayName()}
          frame={props.item.image ?? undefined}
        />
      </Match>

      <Match when={props.item.type === "nameplate"}>
        <PlateBox data-size={sz()}>
          <Nameplate src={props.item.image ?? undefined} playing />
          <Avatar
            size={sz() === "sm" ? 20 : sz() === "md" ? 24 : 34}
            src={props.user?.animatedAvatarURL}
            fallback={displayName()}
          />
          <span class="label">{displayName()}</span>
        </PlateBox>
      </Match>

      <Match when={props.item.type === "sticker_pack"}><img src="/stickers/snow-day/wave-still.webp" alt={props.item.name} width={AVATAR_SIZE[sz()]} /></Match>
      <Match when={props.item.type === "room_item"}>
        <RoomItemArt item={props.item} size={ROOM_SIZE[sz()]} />
      </Match>

      <Match when={props.item.type === "vibe"}>
        <VibeEmojis
          vibe={{
            emojis: props.item.preset?.emojis ?? [],
            animation: props.item.style ?? "none",
            text: "",
          }}
          size={VIBE_SIZE[sz()]}
          style={{ gap: sz() === "sm" ? "4px" : "8px" }}
        />
      </Match>

      <Match when={props.item.type === "profile_frame"}>
        <MiniProfile data-pf="" data-size={sz()}>
          <ProfileFrameOverlay
            frame={profileFrameOf(props.item)}
            inset={sz() === "sm" ? "3px" : "5px"}
            scale={sz() === "sm" ? 0.24 : sz() === "md" ? 0.3 : 0.44}
            noCrest
          />
          <Avatar
            size={sz() === "sm" ? 26 : sz() === "md" ? 32 : 48}
            src={props.user?.animatedAvatarURL}
            fallback={displayName()}
          />
        </MiniProfile>
      </Match>

      <Match when={props.item.type === "profile_effect"}>
        <MiniProfile data-fx-host="" data-size={sz()}>
          <ProfileEffectOverlay effect={profileEffectOf(props.item)} hover />
          <div class="anchor" data-fx-anchor="">
            <Avatar
              size={sz() === "sm" ? 26 : sz() === "md" ? 32 : 48}
              src={props.user?.animatedAvatarURL}
              fallback={displayName()}
            />
          </div>
          <Show when={sz() !== "sm"}>
            <span class="fx-bar" />
          </Show>
        </MiniProfile>
      </Match>
    </Switch>
  );
}

const NameBox = styled("span", {
  base: {
    fontWeight: 800,
    lineHeight: 1.15,
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    "&[data-size=sm]": { fontSize: "20px" },
    "&[data-size=md]": { fontSize: "22px" },
    "&[data-size=lg]": { fontSize: "30px" },
  },
});

const PlateBox = styled("span", {
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    overflow: "hidden",
    color: "#fff",
    fontWeight: 700,
    background: "rgba(18, 20, 30, 0.72)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.12)",
    "& > :not(:first-child)": { position: "relative", zIndex: 1 },
    "& .label": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      textShadow: "0 1px 3px rgba(0,0,0,0.65)",
    },
    "&[data-size=sm]": {
      width: "60px",
      height: "32px",
      gap: "4px",
      padding: "0 6px",
      borderRadius: "8px",
      fontSize: "10px",
    },
    "&[data-size=md]": {
      width: "112px",
      height: "42px",
      gap: "6px",
      padding: "0 8px",
      borderRadius: "10px",
      fontSize: "12px",
    },
    "&[data-size=lg]": {
      width: "210px",
      height: "52px",
      gap: "9px",
      padding: "0 14px",
      borderRadius: "14px",
      fontSize: "15px",
    },
  },
});

const MiniProfile = styled("span", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    overflow: "hidden",
    background:
      "radial-gradient(circle at 50% 28%, rgba(124,92,255,0.24), rgba(14,16,24,0.92))",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.12)",
    "& .anchor": {
      position: "relative",
      zIndex: 1,
      display: "grid",
      placeItems: "center",
    },
    "& .fx-bar": {
      position: "relative",
      zIndex: 1,
      width: "56%",
      height: "5px",
      borderRadius: "999px",
      background: "rgba(255,255,255,0.24)",
    },
    "&[data-fx-host][data-size]": { width: "30.375px", "&[data-size=md]": { width: "36px" }, "&[data-size=lg]": { width: "66.375px" }, boxSizing: "border-box", flex: "none", justifySelf: "center" },
    "&[data-size=sm]": { width: "54px", height: "54px", borderRadius: "12px" },
    "&[data-size=md]": { width: "86px", height: "64px", borderRadius: "12px", gap: "4px", paddingBlock: "6px" },
    "&[data-size=lg]": { width: "160px", height: "118px", borderRadius: "16px", gap: "8px", paddingBlock: "10px" },
  },
});
