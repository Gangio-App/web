import { Match, Show, Switch } from "solid-js";

import { ImageEmbed, Message, TextEmbed as TextEmbedClass, WebsiteEmbed } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { MessageContextMenu } from "@revolt/app";
import { Markdown } from "@revolt/markdown";
import { RenderAnchor } from "@revolt/markdown/plugins/anchors";
import { useModals } from "@revolt/modal";
import { Text } from "@revolt/ui/components/design";
import { Column } from "@revolt/ui/components/layout";
import { OverflowingText, SizedContent } from "@revolt/ui/components/utils";

import { Attachment } from "./Attachment";
import { VideoPlayer } from "./MediaPlayer";
import { SpecialEmbed } from "./SpecialEmbed";

const Base = styled("div", {
  base: {
    width: "fit-content",

    display: "flex",
    maxWidth: "calc(min(100%, 420px))",
    flexDirection: "row",
    gap: "12px",
    padding: "12px 14px",
    borderRadius: "18px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    borderInlineStart:
      "3px solid var(--md-sys-color-primary)",
  },
});

const SiteInformation = styled("div", {
  base: {
    display: "flex",
    flexDirection: "row",
    gap: "var(--gap-md)",
  },
});

const Favicon = styled("img", {
  base: {
    width: "14px",
    height: "14px",
    flexShrink: 0,
  },
});

const PreviewImage = styled("img", {
  base: {
    maxWidth: "120px",
    maxHeight: "120px",
    borderRadius: "var(--borderRadius-md)",
  },
});

const Title = styled("span", {
  base: {
    minWidth: 0,
    flexShrink: 1,

    fontSize: "15px",
    fontWeight: 800,
    letterSpacing: "-0.01em",
    color: "var(--md-sys-color-on-surface) !important",
  },
});

const Content = styled(Column, {
  base: {
    minWidth: 0,
  },
});

const Description = styled("div", {
  base: {
    fontSize: "12.5px",
    lineHeight: 1.45,
    overflow: "hidden",
    wordWrap: "break-word",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

/** A preview that failed to load must not leave an empty box behind */
const hideBroken = (event: Event) => {
  const img = event.currentTarget as HTMLImageElement;
  const box = img.parentElement;
  img.remove();
  if (box && box.children.length === 0) box.style.display = "none";
};

/**
 * Text Embed
 */
export function TextEmbed(props: { embed: TextEmbedClass | WebsiteEmbed; message?: Message }) {
  const { openModal } = useModals();

  /**
   * Determine whether this is a "rich" special embed that shows its own internal metadata
   */
  const isSpecial = () =>
    props.embed.type === "Website" &&
    !!(props.embed as WebsiteEmbed).specialContent?.type &&
    (props.embed as WebsiteEmbed).specialContent?.type !== "None" &&
    (props.embed as WebsiteEmbed).specialContent?.type !== "GIF";

  return (
    <Base style={{ "border-color": props.embed.colour }}>
      <Content gap={isSpecial() ? "sm" : "md"} grow>
        <Show
          when={
            props.embed.type === "Website" &&
            (props.embed as WebsiteEmbed).siteName
          }
        >
          <SiteInformation>
            <Show when={props.embed.iconUrl}>
              <Favicon
                loading="lazy"
                draggable={false}
                src={props.embed.proxiedIconURL}
                onError={(e) => (e.currentTarget.style.display = "none")}
              />
            </Show>
            <OverflowingText>
              <Text class="label" size="small">
                {(props.embed as WebsiteEmbed).siteName}
              </Text>
            </OverflowingText>
          </SiteInformation>
        </Show>

        <Show when={props.embed.title && !isSpecial()}>
          <RenderAnchor href={props.embed.url}>
            <Title>
              <OverflowingText>{props.embed.title}</OverflowingText>
            </Title>
          </RenderAnchor>
        </Show>

        <Show when={props.embed.description && !isSpecial()}>
          <Description>
            <Switch fallback={props.embed.description}>
              <Match when={props.embed.type === "Text"}>
                <Markdown content={props.embed.description!} />
              </Match>
            </Switch>
          </Description>
        </Show>

        <Show
          when={
            props.embed.type === "Text" && (props.embed as TextEmbedClass).media
          }
        >
          <Attachment file={(props.embed as TextEmbedClass).media!} />
        </Show>

        <Show when={props.embed.type === "Website"}>
          <Switch>
            <Match
              when={
                (props.embed as WebsiteEmbed).specialContent?.type &&
                (props.embed as WebsiteEmbed).specialContent?.type !== "None"
              }
            >
              <SpecialEmbed embed={props.embed as WebsiteEmbed} />
            </Match>
            <Match when={(props.embed as WebsiteEmbed).video}>
              <SizedContent
                width={(props.embed as WebsiteEmbed).video!.width}
                height={(props.embed as WebsiteEmbed).video!.height}
              >
                <VideoPlayer src={(props.embed as WebsiteEmbed).video!.proxiedURL} />
              </SizedContent>
            </Match>
            <Match
              when={
                (props.embed as WebsiteEmbed).image?.size === "Large" &&
                !isSpecial()
              }
            >
              <SizedContent
                width={(props.embed as WebsiteEmbed).image!.width}
                height={(props.embed as WebsiteEmbed).image!.height}
              >
                <img
                  src={(props.embed as WebsiteEmbed).image!.proxiedURL}
                  loading="lazy"
                  onError={hideBroken}
                  class={css({ cursor: "pointer" })}
                  onClick={() =>
                    openModal({
                      type: "image_viewer",
                      embed: (props.embed as WebsiteEmbed).image!,
                      message: props.message,
                    })
                  }
                  use:floating={{ contextMenu: props.message ? () => <MessageContextMenu message={props.message} picture={{ embed: (props.embed as WebsiteEmbed).image as ImageEmbed }} /> : undefined }}
                />
              </SizedContent>
            </Match>
          </Switch>
        </Show>
      </Content>

      <Show
        when={
          props.embed.type === "Website" &&
          (props.embed as WebsiteEmbed).image?.size === "Preview" &&
          !(props.embed as WebsiteEmbed).video &&
          !isSpecial()
        }
      >
        <PreviewImage
          src={(props.embed as WebsiteEmbed).image!.proxiedURL}
          loading="lazy"
          onError={hideBroken}
        />
      </Show>
    </Base>
  );
}
