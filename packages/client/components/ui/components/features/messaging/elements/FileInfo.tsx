import {
  BiRegularHeadphone,
  BiSolidFile,
  BiSolidFileTxt,
  BiSolidImage,
  BiSolidVideo,
} from "solid-icons/bi";
import { Match, Show, Switch } from "solid-js";

import { File, MessageEmbed } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Column, Row } from "@revolt/ui/components/layout";
import { humanFileSize } from "@revolt/ui/components/utils";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Base container
 */
const Base = styled(Row, {
  base: {
    gap: "12px",
    minWidth: 0,
  },
});

/** Accent-tinted square behind the file type icon */
const Icon = styled("div", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "40px",
    height: "40px",
    borderRadius: "10px",
    color: "var(--md-sys-color-primary)",
    background: "color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent)",
  },
});

const Name = styled("a", {
  base: {
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    textDecoration: "none",
    "&:hover": { textDecoration: "underline" },
  },
});

const Meta = styled("span", {
  base: {
    fontSize: "12px",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

const Download = styled("a", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "36px",
    height: "36px",
    borderRadius: "10px",
    color: "var(--md-sys-color-on-surface-variant)",
    transition: "background 0.15s ease-out, color 0.15s ease-out",
    "&:hover": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});

interface Props {
  /**
   * File information
   */
  file?: File;

  /**
   * Embed information
   */
  embed?: MessageEmbed;
}

/**
 * Information about a given attachment or embed
 */
export function FileInfo(props: Props) {
  return (
    <Base align>
      <Icon>
        <Switch fallback={<BiSolidFile size={22} />}>
          <Match
            when={
              props.file?.metadata.type === "Image" ||
              props.embed?.type === "Image"
            }
          >
            <BiSolidImage size={22} />
          </Match>
          <Match
            when={
              props.file?.metadata.type === "Video" ||
              props.embed?.type === "Video"
            }
          >
            <BiSolidVideo size={22} />
          </Match>
          <Match when={props.file?.metadata.type === "Audio"}>
            <BiRegularHeadphone size={22} />
          </Match>
          <Match when={props.file?.metadata.type === "Text"}>
            <BiSolidFileTxt size={22} />
          </Match>
        </Switch>
      </Icon>
      <Column grow gap="none" class={noShrink}>
        <Name
          target="_blank"
          href={props.file?.originalUrl}
          download={props.file?.filename}
        >
          {props.file?.filename}
        </Name>
        <Meta>
          <Show when={props.file?.size}>{humanFileSize(props.file!.size!)}</Show>
          <Show when={extension(props.file?.filename)}>
            {" · "}
            {extension(props.file?.filename)}
          </Show>
        </Meta>
      </Column>
      <Show when={props.file}>
        <Download
          target="_blank"
          title="Download"
          href={props.file?.originalUrl}
          download={props.file?.filename}
        >
          <Symbol size={20}>download</Symbol>
        </Download>
      </Show>
    </Base>
  );
}

/** "ZIP", "PDF"... from a file name */
function extension(name?: string) {
  const ext = name?.includes(".") ? name.split(".").pop() : undefined;
  return ext && ext.length <= 6 ? ext.toUpperCase() : undefined;
}

const noShrink = css({ minWidth: 0 });
