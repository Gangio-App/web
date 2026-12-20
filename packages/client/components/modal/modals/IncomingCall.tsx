import { createEffect, onCleanup, onMount } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { Channel, User } from "stoat.js";
import { Dialog, DialogProps, iconSize } from "@revolt/ui";
import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useVoice } from "@revolt/rtc";

import MdCall from "@material-design-icons/svg/outlined/call.svg?component-solid";
import MdCallEnd from "@material-design-icons/svg/outlined/call_end.svg?component-solid";

import { Modals } from "../types";

export function IncomingCallModal(
  props: DialogProps & Modals & { type: "incoming_call" }
) {
  const voice = useVoice();
  const ringtone = new Audio("/assets/web/sounds/call/incoming_ringtone.mp3");
  ringtone.loop = true;

  const client = useClient();
  const { showError } = useModals();
  let notification: Notification | undefined;
  let closed = false;
  function stop() {
    ringtone.pause();
    notification?.close();
  }
  function close() {
    if (closed) return;
    closed = true;
    stop();
    props.onClose();
  }
  onMount(() => {
    if (closed) return;
    const timeout = setTimeout(close, 30000);
    onCleanup(() => clearTimeout(timeout));
    void ringtone.play().catch(() => { /* browser requires a user gesture */ });
    if (!document.hasFocus() && typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        notification = new Notification("Incoming call from " + callerName(), {
          icon: props.caller?.avatarURL, tag: "call:" + props.channel.id, silent: true,
        });
        notification.onclick = () => window.focus();
      } catch { /* platform does not support desktop notifications */ }
    }
  });
  createEffect(() => {
    const id = client().user?.id;
    if (!id || props.channel.voiceParticipants.has(id) ||
        (props.caller && !props.channel.voiceParticipants.has(props.caller.id))) close();
  });
  onCleanup(stop);
  const handleAccept = () => {
    const channel = props.channel;
    close();
    void voice.connect(channel).catch(showError);
  };

  const callerName = () => props.caller?.username || "Unknown";

  return (
    <Dialog
      icon={<MdCall {...iconSize(24)} />}
      show={props.show}
      onClose={close}
      title={<Trans>Incoming Call</Trans>}
      actions={[
        {
          text: <Trans>Accept</Trans>,
          onClick: handleAccept,
        },
        {
          text: <Trans>Decline</Trans>,
          onClick: close,
        },
      ]}
    >
      <Trans>
        Incoming call from <b>{callerName()}</b>
      </Trans>
    </Dialog>
  );
}
