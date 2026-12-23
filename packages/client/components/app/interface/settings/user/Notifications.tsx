import { For, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Column } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import {
  getDisableAllSounds,
  getMessageSoundVolume,
  getSoundEnabled,
  getSoundVolume,
  playSound,
  setDisableAllSounds,
  setMessageSoundVolume,
  setSoundEnabled,
  setSoundVolume,
} from "../../../../common/lib/sounds";
import { Callout, RowButton, SettingsCard, SettingsRow, Toggle } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

/** Notification switches live in localStorage as "1" / "0"; NotificationsWorker reads the same keys */
function readBool(key: string, fallback: boolean) {
  if (typeof localStorage === "undefined") return fallback;
  const raw = localStorage.getItem(key);
  return raw === null ? fallback : raw === "1";
}

function useBool(key: string, fallback: boolean) {
  const [value, setValue] = createSignal(readBool(key, fallback));
  return [
    value,
    (next: boolean) => {
      localStorage.setItem(key, next ? "1" : "0");
      setValue(next);
    },
  ] as const;
}

/**
 * Notifications: desktop alerts, what to be told about, sounds
 */
export default function Notifications() {
  const { t } = useLingui();
  const [permission, setPermission] = createSignal<NotificationPermission | "unsupported">("default");

  onMount(() => setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission));

  async function requestPermission() {
    if (typeof Notification === "undefined") return;
    setPermission(await Notification.requestPermission());
  }

  const [preview, setPreview] = useBool("notify_preview", true);
  const [flash, setFlash] = useBool("notify_flash", true);
  const [dms, setDms] = useBool("notify_dms", true);
  const [friendRequests, setFriendRequests] = useBool("notify_friend_requests", true);
  const [friendOnline, setFriendOnline] = useBool("notify_friend_online", false);
  const [reactions, setReactions] = useBool("notify_reactions_to_my_messages", false);
  const [profiles, setProfiles] = useBool("notify_friends_profile_updates", false);
  const [calls, setCalls] = useBool("notify_incoming_calls", true);

  const [muteAll, setMuteAll] = createSignal(getDisableAllSounds());
  const [volume, setVolume] = createSignal(getSoundVolume());
  const [messageVolume, setMessageVolumeSignal] = createSignal(getMessageSoundVolume());

  const sounds = [
    { id: "message_received", icon: "chat", title: () => t`Message received` },
    { id: "incoming_call", icon: "call", title: () => t`Incoming Call` },
    { id: "outgoing_call", icon: "wifi_tethering", title: () => t`Calling...` },
    { id: "message_sent", icon: "send", title: () => t`Message sent` },
    { id: "user_join_voice", icon: "person_add", title: () => t`Someone joins your call` },
    { id: "user_leave_voice", icon: "person_remove", title: () => t`Someone leaves your call` },
    { id: "user_mute_unmute", icon: "mic", title: () => t`Mute / unmute` },
    { id: "user_deafen", icon: "headphones", title: () => t`Deafen / undeafen`, also: "user_undeafen" },
  ] as const;

  return (
    <Column gap="lg">
      <SettingsSection
        id="overview"
        title={<Trans>Overview</Trans>}
        description={<Trans>How Gangio gets your attention.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="notifications_active"
            tone="blue"
            title={<Trans>Desktop notifications</Trans>}
            description={
              permission() === "granted" ? (
                <Trans>On. To change per server or channel, right-click it and pick Notification settings.</Trans>
              ) : permission() === "denied" ? (
                <Trans>Blocked by your browser. Allow notifications for this site in the browser settings.</Trans>
              ) : permission() === "unsupported" ? (
                <Trans>This browser doesn't support notifications.</Trans>
              ) : (
                <Trans>Get notified while Gangio is in the background.</Trans>
              )
            }
            control={
              permission() === "default" ? (
                <RowButton type="button" onClick={requestPermission}>
                  <Trans>Turn on</Trans>
                </RowButton>
              ) : (
                <Toggle label={t`Desktop notifications`} checked={permission() === "granted"} disabled onChange={() => void 0} />
              )
            }
          />
          <SettingsRow
            icon="visibility"
            title={<Trans>Show message previews</Trans>}
            description={<Trans>Show what the message says. Turn off if people can see your screen.</Trans>}
            control={<Toggle label={t`Show message previews`} checked={preview()} onChange={setPreview} />}
          />
          <SettingsRow
            icon="tab"
            title={<Trans>Flash the tab title</Trans>}
            description={<Trans>Blink the page title when something new arrives while you're away.</Trans>}
            control={<Toggle label={t`Flash the tab title`} checked={flash()} onChange={setFlash} />}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="notify" title={<Trans>Notify me when…</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="forum"
            tone="blue"
            title={<Trans>I get a direct message</Trans>}
            control={<Toggle label={t`I get a direct message`} checked={dms()} onChange={setDms} />}
          />
          <SettingsRow
            icon="person_add"
            tone="purple"
            title={<Trans>Someone sends me a friend request</Trans>}
            control={<Toggle label={t`Someone sends me a friend request`} checked={friendRequests()} onChange={setFriendRequests} />}
          />
          <SettingsRow
            icon="call"
            tone="green"
            title={<Trans>Someone calls me</Trans>}
            control={<Toggle label={t`Someone calls me`} checked={calls()} onChange={setCalls} />}
          />
          <SettingsRow
            icon="circle"
            tone="green"
            title={<Trans>Friends come online</Trans>}
            control={<Toggle label={t`Friends come online`} checked={friendOnline()} onChange={setFriendOnline} />}
          />
          <SettingsRow
            icon="add_reaction"
            tone="amber"
            title={<Trans>Someone reacts to my messages</Trans>}
            control={<Toggle label={t`Someone reacts to my messages`} checked={reactions()} onChange={setReactions} />}
          />
          <SettingsRow
            icon="badge"
            title={<Trans>Friends update their profile</Trans>}
            control={<Toggle label={t`Friends update their profile`} checked={profiles()} onChange={setProfiles} />}
          />
        </SettingsCard>
        <Callout>
          <Trans>Message requests and spam never notify you. Busy mode mutes everything; Focus mode only lets mentions through.</Trans>
        </Callout>
      </SettingsSection>

      <SettingsSection id="sounds" title={<Trans>Sounds</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="volume_off"
            tone="red"
            title={<Trans>Mute all sounds</Trans>}
            description={<Trans>Includes voice sound effects.</Trans>}
            control={
              <Toggle
                label={t`Mute all sounds`}
                checked={muteAll()}
                onChange={(v) => {
                  setDisableAllSounds(v);
                  setMuteAll(v);
                }}
              />
            }
          />
          <SettingsRow
            icon="volume_up"
            title={<Trans>Sound volume</Trans>}
            control={<b>{Math.round(volume() * 100)}%</b>}
            below={
              <Slider
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={volume()}
                style={{ "--fill": `${volume() * 100}%` }}
                onInput={(e) => {
                  const v = Number(e.currentTarget.value);
                  setSoundVolume(v);
                  setVolume(v);
                }}
              />
            }
          />
          <SettingsRow
            icon="chat"
            title={<Trans>Message volume</Trans>}
            control={<b>{Math.round(messageVolume() * 100)}%</b>}
            below={
              <Slider
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={messageVolume()}
                style={{ "--fill": `${messageVolume() * 100}%` }}
                onInput={(e) => {
                  const v = Number(e.currentTarget.value);
                  setMessageSoundVolume(v);
                  setMessageVolumeSignal(v);
                }}
              />
            }
          />
          <For each={sounds}>
            {(sound) => {
              const [on, setOn] = createSignal(getSoundEnabled(sound.id));
              return (
                <SettingsRow
                  icon={sound.icon}
                  title={sound.title()}
                  control={
                    <>
                      <PreviewButton
                        type="button"
                        title={t`Preview`}
                        disabled={muteAll()}
                        onClick={() => void playSound(sound.id)}
                      >
                        <Symbol size={20}>play_arrow</Symbol>
                      </PreviewButton>
                      <Toggle
                        label={sound.title()}
                        checked={on()}
                        disabled={muteAll()}
                        onChange={(v) => {
                          setSoundEnabled(sound.id, v);
                          if ("also" in sound) setSoundEnabled(sound.also, v);
                          setOn(v);
                        }}
                      />
                    </>
                  }
                />
              );
            }}
          </For>
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}

const Slider = styled("input", {
  base: {
    appearance: "none",
    width: "100%",
    height: "6px",
    borderRadius: "999px",
    outline: "none",
    cursor: "pointer",
    background:
      "linear-gradient(to right, var(--md-sys-color-primary) var(--fill), var(--md-sys-color-surface-container-highest) var(--fill))",
    "&::-webkit-slider-thumb": {
      appearance: "none",
      width: "16px",
      height: "16px",
      borderRadius: "50%",
      background: "#fff",
      boxShadow: "0 1px 4px rgba(0,0,0,0.35)",
      transition: "transform 0.12s",
    },
    "&::-webkit-slider-thumb:hover": { transform: "scale(1.15)" },
    "&::-moz-range-thumb": { width: "16px", height: "16px", border: "none", borderRadius: "50%", background: "#fff" },
  },
});

const PreviewButton = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    _hover: { color: "var(--md-sys-color-on-surface)" },
    _disabled: { opacity: 0.4, cursor: "default" },
  },
});
