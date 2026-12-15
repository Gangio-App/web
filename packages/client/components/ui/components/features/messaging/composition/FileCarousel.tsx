import { For, Match, Show, Switch } from "solid-js";

import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { CONFIGURATION } from "@revolt/common";
import { ALLOWED_IMAGE_TYPES } from "@revolt/state/stores/Draft";
import { OverflowingText, iconSize } from "@revolt/ui/components/utils";

import MdAdd from "@material-design-icons/svg/outlined/add.svg?component-solid";
import MdClose from "@material-design-icons/svg/outlined/close.svg?component-solid";
import MdFile from "@material-design-icons/svg/outlined/description.svg?component-solid";

interface Props {
  /**
   * Files to display in carousel
   */
  files: string[];

  /**
   * Get file by ID
   * @param fileId ID
   */
  getFile(fileId: string): {
    file: File;
    dataUri?: string;
  };

  /**
   * Invoke file picker to add file
   */
  addFile(): void;

  /**
   * Remove file by ID
   * @param fileId ID
   */
  removeFile(fileId: string): void;
}

/**
 * Determine file size
 * @param size Bytes
 * @returns Human-readable size
 */
export function determineFileSize(size: number) {
  if (size > 1e6) {
    return `${(size / 1e6).toFixed(2)} MB`;
  } else if (size > 1e3) {
    return `${(size / 1e3).toFixed(2)} KB`;
  }

  return `${size} B`;
}

/**
 * File carousel
 */
export function FileCarousel(props: Props) {
  return (
    <Show when={props.files.length}>
      <Container>
        <div class={carousel()} use:scrollable={{ direction: "x" }}>
          <For each={props.files}>
            {(id, index) => {
              /**
               * Get the actual file
               */
              const file = () => props.getFile(id);

              /**
               * Handler for removing the file
               */
              const onClick = () => props.removeFile(id);

              return (
                <>
                  <Show when={index() === CONFIGURATION.MAX_ATTACHMENTS}>
                    <Divider />
                  </Show>

                  <Entry ignored={index() >= CONFIGURATION.MAX_ATTACHMENTS}>
                    <PreviewBox>
                      <Switch
                        fallback={
                          <EmptyEntry>
                            <MdFile {...iconSize(32)} />
                            <span class="ext">
                              {file().file.name.split(".").pop()?.slice(0, 5)}
                            </span>
                          </EmptyEntry>
                        }
                      >
                        <Match
                          when={ALLOWED_IMAGE_TYPES.includes(file().file.type)}
                        >
                          <Image
                            src={file().dataUri}
                            alt={file().file.name}
                            loading="eager"
                          />
                        </Match>
                      </Switch>
                      <Remove type="button" title="Remove" onClick={onClick}>
                        <MdClose {...iconSize(16)} />
                      </Remove>
                    </PreviewBox>
                    <FileName>
                      <OverflowingText>{file().file.name}</OverflowingText>
                    </FileName>
                    <Size>{determineFileSize(file().file.size)}</Size>
                  </Entry>
                </>
              );
            }}
          </For>
          <AddEntry type="button" title="Add file" onClick={props.addFile}>
            <MdAdd {...iconSize(28)} />
          </AddEntry>
        </div>
      </Container>
    </Show>
  );
}

/**
 * Square tile holding the preview and the remove button
 */
const PreviewBox = styled("div", {
  base: {
    position: "relative",
    width: "var(--preview-size)",
    height: "var(--preview-size)",
    overflow: "hidden",
    borderRadius: "10px",
    background: "var(--md-sys-color-surface-container-highest)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
  },
});

/**
 * Image preview
 */
const Image = styled("img", {
  base: {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
});

/**
 * Remove button, top right of the tile
 */
const Remove = styled("button", {
  base: {
    all: "unset",
    position: "absolute",
    top: "6px",
    right: "6px",
    display: "grid",
    placeItems: "center",
    width: "24px",
    height: "24px",
    borderRadius: "8px",
    cursor: "pointer",
    color: "white",
    fill: "white",
    background: "rgba(0, 0, 0, 0.6)",
    backdropFilter: "blur(6px)",
    transition: "background 0.15s ease-out",
    "&:hover": { background: "#e5484d" },
  },
});

/**
 * Non-image file tile
 */
const EmptyEntry = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px",
    width: "100%",
    height: "100%",
    fill: "var(--md-sys-color-on-surface-variant)",
    "& .ext": {
      fontSize: "11px",
      fontWeight: 700,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});

/**
 * Add another file
 */
const AddEntry = styled("button", {
  base: {
    all: "unset",
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "var(--preview-size)",
    height: "var(--preview-size)",
    cursor: "pointer",
    borderRadius: "10px",
    fill: "var(--md-sys-color-on-surface-variant)",
    border: "1.5px dashed var(--md-sys-color-outline-variant)",
    transition: "background 0.15s ease-out, border-color 0.15s ease-out",
    "&:hover": {
      background: "var(--md-sys-color-surface-container-highest)",
      borderColor: "var(--md-sys-color-primary)",
      fill: "var(--md-sys-color-primary)",
    },
  },
});

/**
 * Carousel entry container
 */
const Entry = styled("div", {
  base: {
    display: "flex",
    flexShrink: 0,
    flexDirection: "column",
    gap: "2px",
    width: "var(--preview-size)",
    opacity: 1,
  },
  variants: {
    ignored: {
      true: {
        opacity: 0.4,
      },
    },
  },
});

/**
 * File name information
 */
const FileName = styled("span", {
  base: {
    marginTop: "4px",
    maxWidth: "var(--preview-size)",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface)",
  },
});

/**
 * File size information
 */
const Size = styled("span", {
  base: {
    fontSize: "11px",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

/**
 * Divider between files to be uploaded and files for next upload
 */
const Divider = styled("div", {
  base: {
    height: "var(--preview-size)",
    flexShrink: 0,
    width: "2px",
    borderRadius: "2px",
    background: "var(--md-sys-color-outline-variant)",
  },
});

/**
 * Inner carousel container
 */
const carousel = cva({
  base: {
    display: "flex",
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "flex-start",
    overflowX: "auto !important",
    gap: "10px",
  },
});

/**
 * Outer carousel container
 */
const Container = styled("div", {
  base: {
    display: "flex",
    userSelect: "none",
    flexDirection: "column",

    padding: "12px",
    margin: "8px 0",
    borderRadius: "12px",

    background: "var(--md-sys-color-surface-container-high)",
    color: "var(--md-sys-color-on-surface)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.05)",

    "--preview-size": "112px",
  },
});
