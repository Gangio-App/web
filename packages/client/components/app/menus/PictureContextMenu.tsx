import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { Message } from "stoat.js";
import { styled } from "styled-system/jsx";

import MdBadge from "@material-design-icons/svg/outlined/badge.svg?component-solid";
import MdBookmark from "@material-design-icons/svg/outlined/bookmark_border.svg?component-solid";
import MdContentCopy from "@material-design-icons/svg/outlined/content_copy.svg?component-solid";
import MdDelete from "@material-design-icons/svg/outlined/delete.svg?component-solid";
import MdDownload from "@material-design-icons/svg/outlined/download.svg?component-solid";
import MdLink from "@material-design-icons/svg/outlined/link.svg?component-solid";
import MdOpenInNew from "@material-design-icons/svg/outlined/open_in_new.svg?component-solid";
import MdReply from "@material-design-icons/svg/outlined/reply.svg?component-solid";
import MdReport from "@material-design-icons/svg/outlined/report.svg?component-solid";
import MdShare from "@material-design-icons/svg/outlined/share.svg?component-solid";
import MdShortcut from "@material-design-icons/svg/outlined/shortcut.svg?component-solid";
import MdZoomIn from "@material-design-icons/svg/outlined/zoom_in.svg?component-solid";
import MdZoomOut from "@material-design-icons/svg/outlined/zoom_out.svg?component-solid";

import { useClient, useUser } from "@revolt/client";
import { copyPicture, savePicture } from "@revolt/common/lib/copyPicture";
import { isSaved, mediaKind, savedMedia, toggleSaved } from "@revolt/common/lib/savedMedia";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import type { Picture } from "@revolt/ui/components/features/messaging/elements/pictures";

import { ContextMenu, ContextMenuButton, ContextMenuDivider } from "./ContextMenu";

const linkOf = (p: Picture) => p.file?.originalUrl ?? p.embed?.url ?? p.gif?.url ?? "";

/** What the picture is called; a linked one gets the end of its address */
function nameOf(p: Picture) {
  if (p.file?.filename) return p.file.filename;
  try {
    return decodeURIComponent(new URL(linkOf(p)).pathname.split("/").pop() || "") || "image.png";
  } catch {
    return "image.png";
  }
}

function sizeOf(p: Picture) {
  const m = (p.file?.metadata ?? p.embed ?? p.gif) as { width?: number; height?: number } | undefined;
  return m?.width && m.height ? { width: m.width, height: m.height } : undefined;
}

/** What can be done with a picture itself, for any menu that is about one */
export function PictureActions(props: { picture: Picture }) {
  const { t } = useLingui();
  const { showError } = useModals();
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  /** Address this page may read the picture from; a GIF that is really a video has none */
  const source = () => props.picture.file?.originalUrl ?? props.picture.embed?.proxiedURL;
  const kind = () => (props.picture.file?.originalUrl ? mediaKind(props.picture.file.contentType, props.picture.file.filename) : undefined);
  savedMedia(token());

  const save = () =>
    toggleSaved(token(), {
      url: props.picture.file!.originalUrl!,
      kind: kind()!,
      name: props.picture.file!.filename ?? null,
      width: sizeOf(props.picture)?.width ?? null,
      height: sizeOf(props.picture)?.height ?? null,
    }).catch(showError);

  return (
    <>
      <Show when={source()}>
        {(url) => (
          <>
            <ContextMenuButton icon={MdContentCopy} onClick={() => copyPicture(url()).catch(() => showError(new Error(t`Couldn't copy the image. Try downloading it instead.`)))}>
              <Trans>Copy image</Trans>
            </ContextMenuButton>
            <ContextMenuButton icon={MdDownload} onClick={() => savePicture(url(), nameOf(props.picture))}>
              <Trans>Download image</Trans>
            </ContextMenuButton>
          </>
        )}
      </Show>
      <Show when={kind()}>
        <ContextMenuButton icon={MdBookmark} onClick={save}>
          {isSaved(props.picture.file!.originalUrl) ? t`Remove from saved media` : t`Save to media`}
        </ContextMenuButton>
      </Show>
      <ContextMenuButton icon={MdLink} onClick={() => navigator.clipboard.writeText(linkOf(props.picture))}>
        <Trans>Copy image link</Trans>
      </ContextMenuButton>
      <ContextMenuButton icon={MdOpenInNew} onClick={() => window.open(linkOf(props.picture), "_blank", "noopener,noreferrer")}>
        <Trans>Open in browser</Trans>
      </ContextMenuButton>
      <Show when={props.picture.file}>
        {(file) => (
          <ContextMenuButton icon={MdBadge} onClick={() => navigator.clipboard.writeText(file().id)}>
            <Trans>Copy attachment ID</Trans>
          </ContextMenuButton>
        )}
      </Show>
    </>
  );
}

/** Right click on a picture in the viewer */
export function PictureContextMenu(props: {
  picture: Picture;
  /** Message it was posted in, if it was opened from one */
  message?: Message;
  zoomed: boolean;
  onZoom: () => void;
  /** Closes the viewer */
  onClose: () => void;
}) {
  const user = useUser();
  const client = useClient();
  const state = useState();
  const { openModal } = useModals();
  const size = () => sizeOf(props.picture);
  const may = (...permission: ("SendMessage" | "ManageMessages")[]) => !!props.message?.channel?.havePermission(...permission);
  const details = () => [size() && `${size()!.width} × ${size()!.height}`, props.picture.file?.humanReadableSize].filter(Boolean).join(" · ");

  /** The viewer has the whole screen and the keyboard, so it goes away first */
  function leave(then: () => void) {
    props.onClose();
    then();
  }

  return (
    <ContextMenu>
      <About>
        <span class="name">{nameOf(props.picture)}</span>
        <Show when={details()}>
          <span class="details">{details()}</span>
        </Show>
      </About>
      <ContextMenuDivider />
      <PictureActions picture={props.picture} />
      <ContextMenuDivider />
      <ContextMenuButton icon={props.zoomed ? MdZoomOut : MdZoomIn} onClick={props.onZoom}>
        {props.zoomed ? <Trans>Fit to screen</Trans> : <Trans>Zoom in</Trans>}
      </ContextMenuButton>
      <Show when={props.message}>
        {(message) => (
          <>
            <ContextMenuDivider />
            <Show when={may("SendMessage")}>
              <ContextMenuButton icon={MdReply} onClick={() => leave(() => state.draft.addReply(message(), user()!.id))}>
                <Trans>Reply</Trans>
              </ContextMenuButton>
            </Show>
            <ContextMenuButton icon={MdShortcut} onClick={() => leave(() => openModal({ type: "forward_message", message: message() }))}>
              <Trans>Forward</Trans>
            </ContextMenuButton>
            <ContextMenuButton icon={MdShare} onClick={() => navigator.clipboard.writeText(location.origin + message().path)}>
              <Trans>Copy message link</Trans>
            </ContextMenuButton>
            <ContextMenuDivider />
            <Show when={message().author?.self || may("ManageMessages")}>
              <ContextMenuButton icon={MdDelete} destructive onClick={() => leave(() => openModal({ type: "delete_message", message: message() }))}>
                <Trans>Delete message</Trans>
              </ContextMenuButton>
            </Show>
            <Show when={!message().author?.self}>
              <ContextMenuButton icon={MdReport} destructive onClick={() => leave(() => openModal({ type: "report_content", target: message(), client: client() }))}>
                <Trans>Report message</Trans>
              </ContextMenuButton>
            </Show>
          </>
        )}
      </Show>
    </ContextMenu>
  );
}

/** Name, dimensions and file size, above the choices */
const About = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    maxWidth: "260px",
    padding: "6px 9px",
    lineHeight: "18px",
    "& .name": { fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .details": {
      fontFamily: "var(--fonts-monospace, ui-monospace, monospace)",
      fontSize: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});
