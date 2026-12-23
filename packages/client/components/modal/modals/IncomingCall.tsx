import { Show, createEffect, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { frameFor } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useVoice } from "@revolt/rtc";
import { loopRing, RING_TIME } from "@revolt/rtc/ringing";
import { DialogProps } from "@revolt/ui";
import { Avatar } from "@revolt/ui/components/design";
import { RingingAvatar } from "@revolt/ui/components/features/voice/callCard/RingingAvatar";
import { SolidIcon } from "@revolt/ui/components/utils/SolidIcon";

import { Modals } from "../types";

/**
 * Someone is calling you in a direct message. A card on top of the app, so
 * you can still see what you were doing before you pick up.
 */
export function IncomingCallModal(
  props: DialogProps & Modals & { type: "incoming_call" },
) {
  const voice = useVoice();
  const client = useClient();
  const { t } = useLingui();
  const { showError } = useModals();
  const name = () => props.caller?.displayName ?? props.caller?.username ?? t`Someone`;

  let stopRing: (() => void) | undefined;
  let notification: Notification | undefined;
  let closed = false;

  function stop() {
    stopRing?.();
    stopRing = undefined;
    notification?.close();
    notification = undefined;
  }
  function close() {
    if (closed) return;
    closed = true;
    stop();
    props.onClose();
  }

  onMount(() => {
    if (closed) return;
    const timeout = setTimeout(close, RING_TIME);
    onCleanup(() => clearTimeout(timeout));
    stopRing = loopRing("incoming_call", "/assets/web/sounds/call/ringtone.mp3");
    if (!document.hasFocus() && typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        notification = new Notification(t`${name()} is calling you`, {
          icon: props.caller?.avatarURL,
          tag: "call:" + props.channel.id,
          silent: true,
          requireInteraction: true,
        });
        notification.onclick = () => {
          const desktop = window.native as unknown as { focus?: () => void } | undefined;
          if (desktop?.focus) desktop.focus();
          else window.focus();
        };
      } catch {
        // this platform has no desktop notifications
      }
    }
  });

  // picked up on another device, or they hung up
  createEffect(() => {
    const id = client().user?.id;
    if (
      !id ||
      props.channel.voiceParticipants.has(id) ||
      (props.caller && !props.channel.voiceParticipants.has(props.caller.id))
    )
      close();
  });
  onCleanup(stop);

  const accept = () => {
    const channel = props.channel;
    close();
    void voice.connect(channel).catch(showError);
  };

  return (
    <Show when={props.show}>
      <Portal mount={document.getElementById("floating") ?? document.body}>
        <Card role="alertdialog" aria-label={t`${name()} is calling you`}>
          <RingingAvatar active size={88}>
            <Avatar
              src={props.caller?.animatedAvatarURL}
              fallback={name()}
              size={88}
              interactive={false}
              frame={props.caller ? frameFor(props.caller.id) : undefined}
            />
          </RingingAvatar>
          <b>{name()}</b>
          <span><Trans>Incoming Call</Trans></span>
          <div class="actions">
            <button type="button" class="decline" onClick={close}>
              <i><SolidIcon name="hangup" size={24} /></i>
              <Trans>Decline</Trans>
            </button>
            <button type="button" class="accept" onClick={accept}>
              <i><SolidIcon name="phone" size={24} /></i>
              <Trans>Accept</Trans>
            </button>
          </div>
        </Card>
      </Portal>
    </Show>
  );
}

const Card = styled("div", {
  base: {
    position: "fixed",
    zIndex: 1000,
    top: "50%",
    left: "50%",
    transform: "translate(-50%, -50%)",
    pointerEvents: "auto",
    width: "min(280px, 100vw - 32px)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    padding: "44px 20px 20px",
    borderRadius: "24px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-low)",
    border: "1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 60%, transparent)",
    boxShadow: "0 24px 64px -16px rgba(0, 0, 0, 0.6)",
    animation: "gangio-ring-in 0.22s cubic-bezier(0.2, 0.9, 0.3, 1.2)",

    "& > b": {
      marginTop: "24px",
      maxWidth: "100%",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "19px",
      fontWeight: 700,
    },
    "& > span": { fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .actions": { display: "flex", justifyContent: "center", gap: "44px", marginTop: "26px" },
    "& button": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "8px",
      minWidth: "64px",
      padding: 0,
      border: "none",
      background: "none",
      color: "var(--md-sys-color-on-surface-variant)",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 600,
      cursor: "pointer",
    },
    "& button i": {
      display: "grid",
      placeItems: "center",
      width: "56px",
      height: "56px",
      borderRadius: "20px",
      color: "#fff",
      transition: "transform 0.15s, filter 0.15s",
    },
    "& button:hover i": { filter: "brightness(1.1)", transform: "translateY(-2px)" },
    "& button:active i": { transform: "scale(0.95)" },
    "& .decline i": { background: "#e5484d" },
    "& .accept i": { background: "#10b981" },
    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
  },
});
