import { pageHidden, resourceMode } from "@revolt/common/lib/resourceMode";
import { previewAt } from "@revolt/common/lib/previewAt";
import { Match, Show, Switch, createSignal, onCleanup } from "solid-js";

import { File, ImageEmbed, Message, VideoEmbed } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { MessageContextMenu } from "@revolt/app";
import { useModals } from "@revolt/modal";
import { Column } from "@revolt/ui/components/layout";
import { SizedContent, Spoiler } from "@revolt/ui/components/utils";

import { FileInfo } from "./FileInfo";
import { AudioPlayer, VideoPlayer } from "./MediaPlayer";
import { SaveMediaButton, Saveable, VoiceMessage, isVoiceMessage } from "./SaveMedia";
import { TextFile } from "./TextFile";
import type { Picture } from "./pictures";

/**
 * List of attachments
 */
export const AttachmentContainer = styled(Column, {
  base: {
    gap: "10px",
    padding: "10px 12px",
    width: "fit-content",
    minWidth: "min(320px, 100%)",
    maxWidth: "min(440px, 100%)",
    borderRadius: "12px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
  },
});

/**
 * Render a given list of files
 */
export function Attachment(props: { file: File; message?: Message; pictures?: Picture[] }) {
  const { openModal } = useModals();
  const [near, setNear] = createSignal(false);
  function observeGif(node: HTMLImageElement) {
    if (props.file.contentType !== "image/gif" || typeof IntersectionObserver === "undefined") {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "160px" });
    observer.observe(node);
    onCleanup(() => observer.disconnect());
  }

  return (
    <Switch fallback={`Could not render ${props.file.metadata.type}!`}>
      {/* first: the recorder's .webm can come back tagged as a video */}
      <Match when={isVoiceMessage(props.file)}>
        <VoiceMessage file={props.file} />
      </Match>
      <Match when={props.file.metadata.type === "Image"}>
        <Saveable file={props.file}>
        <SizedContent
          width={(props.file.metadata as ImageEmbed).width}
          height={(props.file.metadata as ImageEmbed).height}
        >
          <Show when={props.file.isSpoiler}>
            <Spoiler contentType="Image" />
          </Show>
          <img
            ref={observeGif}
            class={css({ cursor: "pointer" })}
            onClick={() =>
              openModal({
                type: "image_viewer",
                file: props.file,
                pictures: props.pictures,
                message: props.message,
              })
            }
            loading="lazy"
            decoding="async"
            src={props.file.contentType === "image/gif"
              ? (near() && !pageHidden() ? props.file.createFileURL() : undefined)
              : previewAt(props.file.createFileURL(), resourceMode() === "eco" ? 440 : window.devicePixelRatio > 1 ? 960 : 512)}
            onError={(e) => {
              if (props.file.contentType === "image/gif") return;
              const src = props.file.createFileURL();
              if (src && e.currentTarget.getAttribute("src") !== src) e.currentTarget.src = src;
            }}
            use:floating={{
              contextMenu: () => (
                <MessageContextMenu message={props.message} file={props.file} />
              ),
            }}
          />
        </SizedContent>
        </Saveable>
      </Match>
      <Match when={props.file.metadata.type === "Video"}>
        <Saveable file={props.file}>
        <SizedContent
          width={(props.file.metadata as VideoEmbed).width}
          height={(props.file.metadata as VideoEmbed).height}
        >
          <Show when={props.file.isSpoiler}>
            <Spoiler contentType="Video" />
          </Show>
          <VideoPlayer
            src={props.file.originalUrl}
            floating={{
              contextMenu: () => (
                <MessageContextMenu message={props.message} file={props.file} />
              ),
            }}
          />
        </SizedContent>
        </Saveable>
      </Match>
      <Match when={props.file.metadata.type === "Audio"}>
        <AttachmentContainer>
          <div style={{ display: "flex", "align-items": "center", gap: "6px" }}>
            <div style={{ flex: 1, "min-width": 0 }}>
              <FileInfo file={props.file} />
            </div>
            <SaveMediaButton file={props.file} inline />
          </div>
          <SizedContent width={360} height={48}>
            <AudioPlayer
              src={props.file.originalUrl}
              floating={{
                contextMenu: () => (
                  <MessageContextMenu
                    message={props.message}
                    file={props.file}
                  />
                ),
              }}
            />
          </SizedContent>
        </AttachmentContainer>
      </Match>
      <Match when={props.file.metadata.type === "File"}>
        <AttachmentContainer>
          <FileInfo file={props.file} />
        </AttachmentContainer>
      </Match>
      <Match when={props.file.metadata.type === "Text"}>
        <AttachmentContainer>
          <FileInfo file={props.file} />
          <SizedContent width={480} height={120}>
            <TextFile file={props.file} />
          </SizedContent>
        </AttachmentContainer>
      </Match>
    </Switch>
  );
}
