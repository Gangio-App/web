import { StickerTab } from "@revolt/app/interface/GhostStickers";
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
import { GENESIS_UPLOAD_LIMIT, slowmodeFor, uploadLimitFor } from "@revolt/common/lib/gangio";
import { useGenesisTier } from "@revolt/app/interface/GenesisIcon";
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

import { PlusMenu, type PlusItem, VoiceRecorder, composerButtons } from "./ComposerExtras";
import { NEW_THREAD_EVENT, isThread, joinOnPost } from "@revolt/common/lib/threads";

interface Props {
  /**
   * Channel to compose for
   */
  channel: Channel;

  /**
   * Notify parent component when a message is sent
   */
  onMessageSend?: () => void;

  /**
   * Everything sent from here answers this message (a post in a media channel)
   */
  replyTo?: string;
}

/**
 * Message composition engine
 */
export function MessageComposition(props: Props) {
  const state = useState();
  const { t } = useLingui();
  const client = useClient();
  const genesisTier = useGenesisTier();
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
  const [plusMenu, setPlusMenu] = createSignal(false);
  const [recording, setRecording] = createSignal(false);
  const [recordError, setRecordError] = createSignal<string>();
  createEffect(() => {
    if (!recordError()) return;
    const id = setTimeout(() => setRecordError(), 4000);
    onCleanup(() => clearTimeout(id));
  });
  const canUpload = () => props.channel.havePermission("UploadFiles");
  /** Ctrl+Alt+V starts (or sends) a voice message */
  const voiceKey = (e: KeyboardEvent) => {
    if (e.ctrlKey && e.altKey && e.key.toLowerCase() === "v" && canUpload()) {
      e.preventDefault();
      if (!recording()) setRecording(true);
    }
  };
  document.addEventListener("keydown", voiceKey);
  onCleanup(() => document.removeEventListener("keydown", voiceKey));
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
    // posting in a thread joins it
    joinOnPost(state.auth.getSession()?.token, props.channel);

    // Record send time and immediately activate cooldown
    const slowMode = getSlowModeSeconds();
    if (slowMode && !isSlowModeExempt()) {
      sessionStorage.setItem("slowmode_last_sent_" + props.channel.id, Date.now().toString());
      setSlowModeCooldown(slowMode);
    }

    if (props.replyTo) {
      const current = draft();
      const replies = [
        ...(current?.replies ?? []).filter((reply) => reply.id !== props.replyTo).slice(0, CONFIGURATION.MAX_REPLIES - 1),
        { id: props.replyTo, mention: false },
      ];
      if (typeof useContent === "string") return state.draft.sendDraft(client(), props.channel, { content: useContent, replies });
      if (!canSend()) return;
      state.draft.setDraft(props.channel.id, { ...current, replies });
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
      return state.draft.sendDraft(client(), props.channel, { content: useContent });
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
    // boosted servers get a bigger upload limit, Genesis members 400 MB anywhere
    const maxSize = Math.max(
      Number(CONFIGURATION.MAX_FILE_SIZE) || 0,
      uploadLimitFor(props.channel.serverId || undefined),
      genesisTier(client().user?.id) ? GENESIS_UPLOAD_LIMIT : 0,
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
  /** What the + menu offers here */
  const plusItems = (): PlusItem[] => {
    const items: PlusItem[] = [];
    if (canUpload()) {
      items.push({ icon: "attach_file", label: t`Upload file`, onSelect: addFile });
      items.push({ icon: "mic", label: t`Send voice message`, keys: ["Ctrl", "Alt", "V"], onSelect: () => setRecording(true) });
    }
    if (props.channel.type === "TextChannel" && props.channel.serverId && !isThread(props.channel) && !props.replyTo) {
      items.push({ icon: "forum", label: t`Create thread`, onSelect: () => window.dispatchEvent(new Event(NEW_THREAD_EVENT)) });
    }
    if (props.channel.type !== "SavedMessages" && !props.replyTo) {
      items.push({ icon: "ballot", label: t`Create a poll`, onSelect: () => openModal({ type: "create_poll", channel: props.channel }) });
      items.push({ icon: "hourglass_top", label: t`Time capsule`, onSelect: () => openModal({ type: "create_capsule", channel: props.channel }) });
    }
    if (props.channel.type === "DirectMessage" && props.channel.recipient && !props.channel.recipient.bot) {
      items.push({
        icon: "redeem",
        label: t`Send a gift`,
        onSelect: () => openModal({ type: "send_gift", user: props.channel.recipient!, channel: props.channel }),
      });
    }
    return items;
  };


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
          // after a refresh the draft is back before its message is
          const message = () => client()!.messages.get(reply.id);
          if (!message()) props.channel.fetchMessage(reply.id).catch(() => {});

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
              message={message()}
              mention={reply.mention}
              toggle={toggle}
              dismiss={dismiss}
              self={message()?.authorId === client()!.user!.id}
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
            <MessageBox.InlineIcon size="wide">
              <span
                class="plus"
                style={{ position: "relative", display: "inline-flex" }}
                use:floating={{ tooltip: plusMenu() ? undefined : { placement: "top", content: t`Upload, voice message and more` } }}
              >
                <IconButton aria-label={t`More options`} onPress={() => setPlusMenu((v) => !v)}>
                  <Symbol>add</Symbol>
                </IconButton>
                <Show when={plusMenu()}>
                  <PlusMenu
                    onClose={() => setPlusMenu(false)}
                    items={plusItems()}
                    extra={
                      <Show when={props.channel.type !== "SavedMessages"}>
                        <div class="sep" />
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
                                  setPlusMenu(false);
                                }}
                              >
                                <span>{x.emoji}</span>
                                {toneLabel(x.key)}
                              </button>
                            )}
                          </For>
                        </div>
                      </Show>
                    }
                  />
                </Show>
              </span>
            </MessageBox.InlineIcon>
          }
          replaceEditor={
            recording() ? (
              <VoiceRecorder
                onCancel={() => setRecording(false)}
                onError={(msg) => setRecordError(msg)}
                onSend={(file) => {
                  setRecording(false);
                  onFiles([file]);
                  setTimeout(() => sendMessage(), 0);
                }}
              />
            ) : undefined
          }
          notice={recordError()}
          actionsEnd={
            <CompositionMediaPicker
              stickers={close => <StickerTab disabled={slowModeCooldown() > 0} close={close}
                send={(index, receipt) => void sendMessage("[Snow Day:" + index + ":" + receipt + "]")} />}
              onMessage={sendMessage}
              onTextReplacement={(text) => setNodeReplacement([text])}
            >
              {(triggerProps) => (
                <>
                  <Show when={tone()}>
                    <MessageBox.InlineIcon size="normal">
                      <span
                        style={{ display: "inline-flex" }}
                        use:floating={{ tooltip: { placement: "top", content: t`Tone: ${toneLabel(tone()!)} (click to clear)` } }}
                      >
                        <IconButton aria-label={t`Clear tone`} onPress={() => setTone(undefined)}>
                          <span style={{ "font-size": "18px", "line-height": 1 }}>
                            {TONES.find((x) => x.key === tone())!.emoji}
                          </span>
                        </IconButton>
                      </span>
                    </MessageBox.InlineIcon>
                  </Show>
                  <Show when={composerButtons().stickers}>
                    <MessageBox.InlineIcon size="normal">
                      <span style={{ display: "inline-flex" }} use:floating={{ tooltip: { placement: "top", content: t`Stickers` } }}>
                        <IconButton aria-label={t`Stickers`} onPress={triggerProps.onClickStickers}>
                          <Symbol>note_stack</Symbol>
                        </IconButton>
                      </span>
                    </MessageBox.InlineIcon>
                  </Show>
                  <Show when={composerButtons().gif}>
                    <MessageBox.InlineIcon size="normal">
                      <span style={{ display: "inline-flex" }} use:floating={{ tooltip: { placement: "top", content: t`GIFs` } }}>
                        <IconButton aria-label={t`GIFs`} onPress={triggerProps.onClickGif}>
                          <Symbol>gif_box</Symbol>
                        </IconButton>
                      </span>
                    </MessageBox.InlineIcon>
                  </Show>
                  <Show when={composerButtons().media}>
                    <MessageBox.InlineIcon size="normal">
                      <span style={{ display: "inline-flex" }} use:floating={{ tooltip: { placement: "top", content: t`Saved media` } }}>
                        <IconButton aria-label={t`Saved media`} onPress={triggerProps.onClickMedia}>
                          <Symbol>photo_library</Symbol>
                        </IconButton>
                      </span>
                    </MessageBox.InlineIcon>
                  </Show>
                  <Show when={composerButtons().emoji}>
                    <MessageBox.InlineIcon size="normal">
                      <span style={{ display: "inline-flex" }} use:floating={{ tooltip: { placement: "top", content: t`Emoji` } }}>
                        <IconButton aria-label={t`Emoji`} onPress={triggerProps.onClickEmoji}>
                          <Symbol>mood</Symbol>
                        </IconButton>
                      </span>
                    </MessageBox.InlineIcon>
                  </Show>
                  <Show when={composerButtons().send}>
                    <MessageBox.InlineIcon size="normal">
                      <span class="send" data-ready={canSend() ? "" : undefined} style={{ display: "inline-flex" }}>
                        <IconButton aria-label={t`Send`} isDisabled={!canSend()} onPress={sendMessage}>
                          <Symbol fill={true}>send</Symbol>
                        </IconButton>
                      </span>
                    </MessageBox.InlineIcon>
                  </Show>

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
          hasActionsAppend={false}
          actionsAppend={null}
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

