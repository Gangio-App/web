import "./channelSheets.css";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { useLingui, Trans } from "@lingui-solid/solid/macro";

import { Markdown } from "@revolt/markdown";
import { Dialog, DialogProps } from "@revolt/ui";

import { Modals } from "../types";

export function ChannelInfoModal(
  props: DialogProps & Modals & { type: "channel_info" },
) {
  const { t } = useLingui();
  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      minWidth={440} padding={0}
    >
      <section class="channel-summary">
        <header>
          <div class="channel-glyph"><Symbol size={24}>{props.channel.type === "VoiceChannel" ? "volume_up" : "tag"}</Symbol></div>
          <div><small><Trans>Channel description</Trans></small><h2>{props.channel.name}</h2></div>
          <button type="button" aria-label={t`Close`} onClick={props.onClose}><Symbol size={20}>close</Symbol></button>
        </header>
        <div class="channel-topic"><Markdown content={props.channel.description || t`No description provided.`} /></div>
      </section>
    </Dialog>
  );
}
