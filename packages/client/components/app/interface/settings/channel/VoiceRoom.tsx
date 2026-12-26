import { For, Show, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { roomTheme, setRoomTheme, serverBoostLevel } from "@revolt/common/lib/gangio";
import { DEFAULT_ROOM, ROOM_THEMES, isRoomTheme } from "@revolt/rtc/room/themes";
import type { RoomTheme } from "@revolt/rtc/room/types";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { SettingsSection } from "../_layout/Section";

import { ChannelSettingsProps } from "../ChannelSettings";

/**
 * Which 3D room a voice channel uses. Only people with Manage Server pick it;
 * everyone in the call sees the change right away.
 */
export default function VoiceRoomSettings(props: ChannelSettingsProps) {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  const [current, setCurrent] = createSignal<RoomTheme>(DEFAULT_ROOM);
  const [saving, setSaving] = createSignal<RoomTheme>();
  const [error, setError] = createSignal("");
  const locked = (th: RoomTheme) => th === "gameroom" && serverBoostLevel(props.channel.serverId) < 1;
  const canPick = () => !!props.channel.server?.havePermission("ManageServer");

  onMount(() => {
    void roomTheme(token(), props.channel.id)
      .then((th) => isRoomTheme(th) && setCurrent(th))
      .catch(() => void 0);
  });

  async function pick(th: RoomTheme) {
    if (th === current() || !canPick() || locked(th)) return;
    setSaving(th);
    setError("");
    try {
      await setRoomTheme(token(), props.channel.id, th);
      setCurrent(th);
    } catch (err) {
      setError(err instanceof Error ? err.message : t`Couldn't change the room`);
    } finally {
      setSaving(undefined);
    }
  }

  function info(th: RoomTheme) {
    switch (th) {
      case "gameroom":
        return { name: t`Game Room`, text: t`Play Okey, 101 Okey or chess at the 3D tables with your friends.`, icon: "sports_esports" };
      case "cinema":
        return { name: t`Cinema`, text: t`Recliners on steps, a stage, a snack bar and lights you can switch. When someone shares their screen, the film lights up the room. Whoever stands on the stage is heard by everyone.`, icon: "theaters" };
      case "rooftop":
        return { name: t`Rooftop`, text: t`String lights and benches under the open sky`, icon: "location_city" };
      case "campfire":
        return { name: t`Campfire`, text: t`Logs around a fire in a quiet forest clearing`, icon: "local_fire_department" };
      default:
        return { name: t`Clubhouse`, text: t`Lava lamps, a cloud sofa, a dance floor and an 8-ball table for two. You can switch the lights.`, icon: "chair" };
    }
  }

  return (
    <SettingsSection
      id="voice_room"
      title={<Trans>3D room</Trans>}
      description={
        <Trans>
          The place people walk around in when they open the room view of this call. Everyone sees the same room.
        </Trans>
      }
    >
      <Grid>
        <For each={ROOM_THEMES}>
          {(th) => (
            <button
              type="button"
              class="room"
              data-on={current() === th ? "" : undefined}
              disabled={!canPick() || !!saving() || locked(th)}
              onClick={() => pick(th)}
            >
              <span class="preview" data-room={th}>
                <img src={th === "gameroom" ? "/rooms/view-gameroom.png" : `/rooms/view-${th}.webp`} alt="" loading="lazy" onError={(e) => e.currentTarget.remove()} />
                <Symbol size={32}>{info(th).icon}</Symbol>
              </span>
              <span class="text">
                <strong>{info(th).name}</strong>
                <span>{info(th).text}</span>
                <Show when={locked(th)}><strong><Trans>Requires Server Level 1</Trans></strong></Show>
              </span>
              <Show when={current() === th}>
                <span class="check">
                  <Symbol size={20} fill>
                    check_circle
                  </Symbol>
                </span>
              </Show>
              <Show when={saving() === th}>
                <span class="check">
                  <Symbol size={20}>progress_activity</Symbol>
                </span>
              </Show>
            </button>
          )}
        </For>
      </Grid>
      <Show when={!canPick()}>
        <Note>
          <Symbol size={18}>lock</Symbol>
          <Trans>Only people with Manage Server can change the room.</Trans>
        </Note>
      </Show>
      <Show when={error()}>
        <Note data-error="">
          <Symbol size={18}>error</Symbol>
          {error()}
        </Note>
      </Show>
    </SettingsSection>
  );
}

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: "12px",
    "& .room": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
      padding: 0,
      border: "none",
      borderRadius: "16px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
      transition: "box-shadow 0.15s, transform 0.15s",
      _hover: { transform: "translateY(-2px)" },
      _disabled: { cursor: "default", transform: "none" },
    },
    "& .room[data-on]": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& .preview": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      aspectRatio: "16 / 9",
      color: "rgba(255,255,255,0.7)",
      background: "#1d1828",
    },
    "& .preview[data-room=rooftop]": { background: "#1b2236" },
    "& .preview[data-room=campfire]": { background: "#16201a" },
    "& .preview[data-room=lounge]": { background: "#2a2030" },
    "& .preview[data-room=cinema]": { background: "#2a1418" },
    "& .preview img": { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" },
    "& .text": { display: "flex", flexDirection: "column", gap: "3px", padding: "12px 14px 14px" },
    "& .text strong": { fontSize: "14px", fontWeight: 800 },
    "& .text span": { fontSize: "12.5px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
    "& .check": {
      position: "absolute",
      top: "10px",
      right: "10px",
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});

const Note = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    "&[data-error]": { color: "#e5484d" },
  },
});
