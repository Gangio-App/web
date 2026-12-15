import { styled } from "styled-system/jsx";
import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Channel } from "stoat.js";

import { CompositionContextMenu } from "@revolt/app";
import { useClient } from "@revolt/client";
import { CONFIGURATION, debounce } from "@revolt/common";
import { slowmodeFor, uploadLimitFor } from "@revolt/common/lib/gangio";
import { Keybind, KeybindAction, createKeybind } from "@revolt/keybinds";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import {
  CompositionMediaPicker,
  FileCarousel,
  FileDropAnywhereCollector,
  FilePasteCollector,
  IconButton,
  MessageBox,
  MessageReplyPreview,
  humanFileSize,
} from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { useSearchSpace } from "@revolt/ui/components/utils/autoComplete";
import { TONES, ToneKey, withTone } from "@revolt/common/lib/tones";

interface Props {
  /**
   * Channel to compose for
   */
  channel: Channel;

  /**
   * Notify parent component when a message is sent
   */
  onMessageSend?: () => void;
}

/**
 * Message composition engine
 */
export function MessageComposition(props: Props) {
  const state = useState();
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();

  createKeybind(KeybindAction.CHAT_JUMP_END, () =>
    setNodeReplacement(["_focus"]),
  );

  createKeybind(KeybindAction.CHAT_FOCUS_COMPOSITION, () =>
    setNodeReplacement(["_focus"]),
  );

  /**
   * Get the draft for the current channel
   * @returns Draft
   */
  function draft() {
    return state.draft.getDraft(props.channel.id);
  }

  // Whether the send button should be active/clickable
  const canSend = createMemo(() => {
    const draftContent = draft()?.content ?? "";
    const draftFiles = draft()?.files ?? [];

    return draftContent.trim().length > 0 || draftFiles.length > 0;
  });

  // TEMP
  function currentValue() {
    return draft()?.content ?? "";
  }

  const [initialValue, setInitialValue] = createSignal([
    currentValue(),
  ] as const);

  const [nodeReplacement, setNodeReplacement] =
    createSignal<readonly [string | "_focus"]>();

  // bind this composition instance to the global node replacement signal
  state.draft._setNodeReplacement = setNodeReplacement;
  onCleanup(() => (state.draft._setNodeReplacement = undefined));

  createEffect(
    on(
      () => props.channel,
      () => setInitialValue([currentValue()]),
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => currentValue(),
      (value) => {
        if (value === "") {
          setInitialValue([""]);
        }
      },
      { defer: true },
    ),
  );
  
  const [slowModeCooldown, setSlowModeCooldown] = createSignal(0);

  /**
   * When our timeout in this server ends. Time isn't reactive, so tick once a
   * second while it runs: the message box comes back by itself when it ends.
   */
  const [clock, setClock] = createSignal(Date.now());
  const clockTimer = setInterval(() => {
    const at = props.channel.server?.member?.timeout;
    if (at && at.getTime() > Date.now() - 2000) setClock(Date.now());
  }, 1000);
  onCleanup(() => clearInterval(clockTimer));
  const timedOutUntil = () => {
    const at = props.channel.server?.member?.timeout;
    return at && at.getTime() > clock() ? at : undefined;
  };
  /** Tone for the next message (joke, serious, …) */
  const [tone, setTone] = createSignal<ToneKey>();
  const [toneMenu, setToneMenu] = createSignal(false);
  let moreRef: HTMLSpanElement | undefined;
  const closeMore = (e: MouseEvent) => {
    if (moreRef && !moreRef.contains(e.target as Node)) setToneMenu(false);
  };
  document.addEventListener("mousedown", closeMore);
  onCleanup(() => document.removeEventListener("mousedown", closeMore));
  const toneLabel = (tone: ToneKey) => {
    switch (tone) {
      case "joke":
        return t`joke`;
      case "serious":
        return t`serious`;
      case "question":
        return t`question`;
      case "hype":
        return t`hype`;
      case "venting":
        return t`venting`;
      case "sarcasm":
        return t`sarcasm`;
    }
  };
  let slowModeInterval: ReturnType<typeof setInterval> | undefined;

  /**
   * Check if the user is exempt from slow mode
   */
  function isSlowModeExempt() {
    return (
      props.channel.havePermission("ExcludeFromSlowmode") ||
      props.channel.havePermission("ManageMessages") ||
      props.channel.havePermission("ManageChannel")
    );
  }

  /**
   * Get the current slow mode value for this channel
   */
  function getSlowModeSeconds(): number {
    return slowmodeFor(props.channel.id) || props.channel.slowMode || 0;
  }

  /**
   * Update the cooldown based on sessionStorage timestamp
   */
  function updateCooldown() {
    const slowMode = getSlowModeSeconds();
    if (!slowMode || isSlowModeExempt()) {
      setSlowModeCooldown(0);
      return;
    }

    const lastSent = parseInt(
      sessionStorage.getItem("slowmode_last_sent_" + props.channel.id) || "0",
      10
    );
    const diff = slowMode * 1000 - (Date.now() - lastSent);
    if (diff > 0) {
      setSlowModeCooldown(Math.ceil(diff / 1000));
    } else {
      setSlowModeCooldown(0);
    }
  }

  // Set up interval to tick down the cooldown
  createEffect(() => {
    // Access reactive properties to track changes
    const slowMode = getSlowModeSeconds();
    const channelId = props.channel.id;

    if (slowModeInterval) {
      clearInterval(slowModeInterval);
      slowModeInterval = undefined;
    }

    if (!slowMode || isSlowModeExempt()) {
      setSlowModeCooldown(0);
      return;
    }

    updateCooldown();
    slowModeInterval = setInterval(updateCooldown, 1000);
    onCleanup(() => {
      if (slowModeInterval) {
        clearInterval(slowModeInterval);
        slowModeInterval = undefined;
      }
    });
  });

  // END TEMP

  /**
   * Keep track of last time we sent a typing packet
   */
  let isTyping: number | undefined = undefined;

  /**
   * Send typing packet
   */
  function startTyping() {
    if (typeof isTyping === "number" && +new Date() < isTyping) return;

    const ws = client()!.events;
    if (ws.state() === 2) {
      isTyping = +new Date() + 2500;
      ws.send({
        type: "BeginTyping",
        channel: props.channel.id,
      });
    }
  }

  /**
   * Send stop typing packet
   */
  function stopTyping() {
    if (isTyping) {
      const ws = client()!.events;
      if (ws.state() === 2) {
        isTyping = undefined;
        ws.send({
          type: "EndTyping",
          channel: props.channel.id,
        });
      }
    }
  }

  /**
   * Stop typing after some time
   */
  const delayedStopTyping = debounce(stopTyping, 1000); // eslint-disable-line solid/reactivity

  /**
   * Send a message using the current draft
   * @param useContent Content to send
   */
  async function sendMessage(useContent?: unknown) {
    if (slowModeCooldown() > 0) return;

    stopTyping();
    props.onMessageSend?.();

    // Record send time and immediately activate cooldown
    const slowMode = getSlowModeSeconds();
    if (slowMode && !isSlowModeExempt()) {
      sessionStorage.setItem("slowmode_last_sent_" + props.channel.id, Date.now().toString());
      setSlowModeCooldown(slowMode);
    }

    if (typeof useContent === "string") {
      const currentDraft = draft();
      if (
        currentDraft?.replies?.length &&
        !currentDraft.content &&
        !currentDraft.files?.length
      ) {
        state.draft.setDraft(props.channel.id, {
          ...currentDraft,
          content: useContent,
        });
        return state.draft.sendDraft(client(), props.channel);
      }
      return props.channel.sendMessage(useContent);
    }

    // tag the message with the chosen tone, then reset it
    const toned = draft();
    if (tone() && toned?.content) {
      state.draft.setDraft(props.channel.id, { ...toned, content: withTone(toned.content, tone()) });
    }
    setTone(undefined);
    state.draft.sendDraft(client(), props.channel);
  }

  /**
   * Shorthand for updating the draft
   */
  function setContent(content: string) {
    state.draft.setDraft(props.channel.id, { content });
    startTyping();
  }

  /**
   * Handle files being added to the draft.
   * @param files List of files
   */
  function onFiles(files: File[]) {
    const rejectedFiles: File[] = [];
    const validFiles: File[] = [];
    // boosted servers get a bigger upload limit
    const maxSize = Math.max(
      Number(CONFIGURATION.MAX_FILE_SIZE) || 0,
      uploadLimitFor(props.channel.serverId || undefined),
    );

    for (const file of files) {
      if (file.size > maxSize) {
        console.log("File too large:", file);
        rejectedFiles.push(file);
      } else {
        validFiles.push(file);
      }
    }

    if (rejectedFiles.length > 0) {
      const maxSizeFormatted = humanFileSize(maxSize);

      if (rejectedFiles.length === 1) {
        const file = rejectedFiles[0];
        const fileSize = humanFileSize(file.size);
        const error = new Error(
          t`The file "${file.name}" (${fileSize}) exceeds the maximum size limit of ${maxSizeFormatted}.`,
        );
        error.name = "File too large";
        openModal({
          type: "error2",
          error,
        });
      } else {
        const error = new Error(
          t`${rejectedFiles.length} files exceed the maximum size limit of ${maxSizeFormatted} and were not uploaded.`,
        );
        error.name = "Files too large";
        openModal({
          type: "error2",
          error,
        });
      }
    }

    for (const file of validFiles) {
      state.draft.addFile(props.channel.id, file);
    }
  }

  // Ctrl+Shift+U from the shortcuts module
  const onUploadShortcut = () => addFile();
  window.addEventListener("gangio:upload", onUploadShortcut);
  onCleanup(() => window.removeEventListener("gangio:upload", onUploadShortcut));

  /**
   * Add a file to the message
   */
  function addFile() {
    const input = document.createElement("input");
    input.accept = "*";
    input.type = "file";
    input.multiple = true;
    input.style.display = "none";

    input.addEventListener("change", async (e) => {
      // Get all attached files
      const files = (e.currentTarget as HTMLInputElement)?.files;

      // Remove element from DOM
      input.remove();

      // Skip execution if no files specified
      if (!files) return;
      onFiles([...files]);
    });

    // iOS requires us to append the file input
    // to DOM to allow us to add any images
    document.body.appendChild(input);
    input.click();
  }

  /**
   * Remove a file by its ID
   * @param fileId File ID
   */
  function removeFile(fileId: string) {
    state.draft.removeFile(props.channel.id, fileId);
  }

  /**
   * Copy selection to clipboard
   */
  function onCopy() {
    document.execCommand("copy");
  }

  /**
   * Cut selection to clipboard
   */
  function onCut() {
    document.execCommand("cut");
  }

  /**
   * Select all text
   */
  function onSelectAll() {
    document.execCommand("selectAll");
  }

  /**
   * Paste text from clipboard
   */
  async function onPasteText() {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setNodeReplacement([text]);
      }
    } catch (err) {
      console.error("Failed to read clipboard:", err);
    }
  }

  /**
   * Paste image from clipboard
   */
  async function onPasteImage() {
    try {
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const item of items) {
        for (const type of item.types) {
          if (type.startsWith("image/")) {
            const blob = await item.getType(type);
            files.push(new File([blob], "pasted_image.png", { type }));
          }
        }
      }
      if (files.length) {
        onFiles(files);
      }
    } catch (err) {
      console.error("Failed to read clipboard:", err);
    }
  }

  const searchSpace = useSearchSpace(() => props.channel, client);

  return (
    <>
      <Show when={state.draft.hasAdditionalElements(props.channel.id)}>
        <Keybind
          keybind={KeybindAction.CHAT_REMOVE_COMPOSITION_ELEMENT}
          onPressed={() => state.draft.popFromDraft(props.channel.id)}
        />
      </Show>
      <FileCarousel
        files={draft().files ?? []}
        getFile={state.draft.getFile}
        addFile={addFile}
        removeFile={removeFile}
      />
      <For each={draft().replies ?? []}>
        {(reply) => {
          const message = client()!.messages.get(reply.id);

          /**
           * Toggle mention on reply
           */
          function toggle() {
            state.draft.toggleReplyMention(props.channel.id, reply.id);
          }

          /**
           * Dismiss a reply
           */
          function dismiss() {
            state.draft.removeReply(props.channel.id, reply.id);
          }

          return (
            <MessageReplyPreview
              message={message}
              mention={reply.mention}
              toggle={toggle}
              dismiss={dismiss}
              self={message?.authorId === client()!.user!.id}
            />
          );
        }}
      </For>
      <div
        use:floating={{
          contextMenu: () => (
            <CompositionContextMenu
              onPasteText={onPasteText}
              onPasteImage={onPasteImage}
              onCopy={onCopy}
              onCut={onCut}
              onSelectAll={onSelectAll}
              hasClipboardImage={props.channel.havePermission("UploadFiles")}
            />
          ),
        }}
        style={{ display: "contents" }}
      >
        <MessageBox
          initialValue={initialValue()}
          nodeReplacement={nodeReplacement()}
          onSendMessage={() => sendMessage()}
          onTyping={delayedStopTyping}
          onEditLastMessage={() => state.draft.setEditingMessage(true)}
          content={draft()?.content ?? ""}
          setContent={setContent}
          actionsStart={
            <Switch fallback={<MessageBox.InlineIcon size="short" />}>
              <Match when={props.channel.havePermission("UploadFiles")}>
                <MessageBox.InlineIcon size="wide">
                  <IconButton onPress={addFile}>
                    <Symbol>add</Symbol>
                  </IconButton>
                </MessageBox.InlineIcon>
              </Match>
            </Switch>
          }
          actionsEnd={
            <CompositionMediaPicker
              onMessage={sendMessage}
              onTextReplacement={(text) => setNodeReplacement([text])}
            >
              {(triggerProps) => (
                <>
                  <Show when={props.channel.type !== "SavedMessages"}>
                    <MessageBox.InlineIcon size="normal">
                      <span
                        ref={moreRef}
                        style={{ display: "inline-flex", position: "relative" }}
                        use:floating={{
                          tooltip: {
                            placement: "top",
                            content: tone() ? t`Tone: ${toneLabel(tone()!)}` : t`More`,
                          },
                        }}
                      >
                        <IconButton aria-label={t`More`} onPress={() => setToneMenu((v) => !v)}>
                          <Show when={tone()} fallback={<Symbol>more_horiz</Symbol>}>
                            <span style={{ "font-size": "18px", "line-height": 1 }}>
                              {TONES.find((x) => x.key === tone())!.emoji}
                            </span>
                          </Show>
                        </IconButton>
                        <Show when={toneMenu()}>
                          <ToneMenu>
                            <Show
                              when={
                                props.channel.type === "DirectMessage" &&
                                props.channel.recipient &&
                                !props.channel.recipient.bot
                              }
                            >
                              <button
                                type="button"
                                class="item"
                                onClick={() => {
                                  setToneMenu(false);
                                  openModal({
                                    type: "send_gift",
                                    user: props.channel.recipient!,
                                    channel: props.channel,
                                  });
                                }}
                              >
                                <Symbol size={20}>redeem</Symbol>
                                <Trans>Send a gift</Trans>
                              </button>
                            </Show>
                            <button
                              type="button"
                              class="item"
                              onClick={() => {
                                setToneMenu(false);
                                openModal({ type: "create_poll", channel: props.channel });
                              }}
                            >
                              <Symbol size={20}>ballot</Symbol>
                              <Trans>Create a poll</Trans>
                            </button>
                            <button
                              type="button"
                              class="item"
                              onClick={() => {
                                setToneMenu(false);
                                openModal({ type: "create_capsule", channel: props.channel });
                              }}
                            >
                              <Symbol size={20}>hourglass_top</Symbol>
                              <Trans>Time capsule</Trans>
                            </button>
                            <div class="label">
                              <Trans>Tone</Trans>
                            </div>
                            <div class="tones">
                              <For each={TONES}>
                                {(x) => (
                                  <button
                                    type="button"
                                    class="tone"
                                    data-on={tone() === x.key ? "" : undefined}
                                    style={{ "--tone": x.colour }}
                                    onClick={() => {
                                      setTone(tone() === x.key ? undefined : x.key);
                                      setToneMenu(false);
                                    }}
                                  >
                                    <span>{x.emoji}</span>
                                    {toneLabel(x.key)}
                                  </button>
                                )}
                              </For>
                            </div>
                          </ToneMenu>
                        </Show>
                      </span>
                    </MessageBox.InlineIcon>
                  </Show>
                  <MessageBox.InlineIcon size="normal">
                    <span
                      style={{ display: "inline-flex" }}
                      use:floating={{ tooltip: { placement: "top", content: t`GIFs` } }}
                    >
                      <IconButton aria-label={t`GIFs`} onPress={triggerProps.onClickGif}>
                        <Symbol>gif_box</Symbol>
                      </IconButton>
                    </span>
                  </MessageBox.InlineIcon>
                  <MessageBox.InlineIcon size="normal">
                    <span
                      style={{ display: "inline-flex" }}
                      use:floating={{ tooltip: { placement: "top", content: t`Emoji` } }}
                    >
                      <IconButton aria-label={t`Emoji`} onPress={triggerProps.onClickEmoji}>
                        <Symbol>mood</Symbol>
                      </IconButton>
                    </span>
                  </MessageBox.InlineIcon>

                  <div ref={triggerProps.ref} />
                </>
              )}
            </CompositionMediaPicker>
          }
          placeholder={
            props.channel.type === "SavedMessages"
              ? t`Save to your notes`
              : props.channel.type === "DirectMessage"
                ? t`Message ${props.channel.recipient?.username}`
                : t`Message ${props.channel.name}`
          }
          sendingAllowed={(clock(), props.channel.havePermission("SendMessage"))}
          timedOutUntil={timedOutUntil()}
          slowMode={getSlowModeSeconds()}
          slowModeCooldown={slowModeCooldown()}
          autoCompleteSearchSpace={searchSpace}
          updateDraftSelection={(start, end) =>
            state.draft.setSelection(props.channel.id, start, end)
          }
          hasActionsAppend={
            state.settings.getValue("appearance:show_send_button") || false
          }
          actionsAppend={
            <Show when={state.settings.getValue("appearance:show_send_button")}>
              <IconButton
                _compositionSendMessage
                size="sm"
                variant={canSend() ? "filled" : "tonal"}
                shape="square"
                isDisabled={!canSend()}
                onPress={sendMessage}
              >
                <Symbol fill={true}>send</Symbol>
              </IconButton>
            </Show>
          }
        />
      </div>
      <FilePasteCollector onFiles={onFiles} />
      <FileDropAnywhereCollector
        onFiles={onFiles}
        targetName={
          props.channel.type === "DirectMessage"
            ? `@${props.channel.recipient?.username}`
            : props.channel.type === "SavedMessages"
              ? "Saved Messages"
              : `#${props.channel.name}`
        }
      />
    </>
  );
}

const ToneMenu = styled("div", {
  base: {
    position: "absolute",
    bottom: "calc(100% + 10px)",
    right: "-8px",
    zIndex: 20,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    padding: "6px",
    width: "240px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 12px 32px -8px rgba(0, 0, 0, 0.5), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
    animation: "gangioFadeUp 0.18s ease-out",
    "& button": {
      all: "unset",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      borderRadius: "10px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .item": { gap: "10px", padding: "8px 10px", fontSize: "14px" },
    "& .item svg, & .item span:first-child": { color: "var(--md-sys-color-on-surface-variant)" },
    "& .label": {
      margin: "6px 10px 2px",
      paddingTop: "8px",
      borderTop: "1px solid var(--md-sys-color-outline-variant)",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .tones": { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px" },
    "& .tone": { gap: "8px", padding: "6px 8px", fontSize: "13px", borderLeft: "3px solid var(--tone)" },
    "& .tone[data-on]": { background: "color-mix(in srgb, var(--tone) 18%, transparent)" },
  },
});

