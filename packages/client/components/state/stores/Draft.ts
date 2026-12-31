import { Accessor, Setter, batch, createSignal } from "solid-js";

import { API, Channel, Client, Message } from "stoat.js";
import { decodeTime, ulid } from "ulid";

import { CONFIGURATION, insecureUniqueId } from "@revolt/common";

import { State } from "..";

import { AbstractStore } from ".";
import { LAYOUT_SECTIONS } from "./Layout";

export interface DraftData {
  /**
   * Message content
   */
  content?: string;

  /**
   * Message IDs being replied to
   */
  replies?: API.ReplyIntent[];

  /**
   * IDs of cached files
   */
  files?: string[];
}

export type UnsentMessage = {
  /**
   * Idempotency key
   */
  idempotencyKey: string;

  /**
   * waiting: goes out by itself once the connection is back
   * failed: the server said no; it's gone when you leave the channel
   */
  status: "sending" | "waiting" | "failed";
} & DraftData;

export interface TextSelection {
  /**
   * Draft we should update
   */
  channelId: string;

  /**
   * Start index of text selection
   */
  start: number;

  /**
   * End index of text selection
   */
  end: number;
}

export type TypeDraft = {
  /**
   * All active message drafts
   */
  drafts: Record<string, DraftData>;

  /**
   * Unsent messages
   */
  outbox: Record<string, UnsentMessage[]>;

  /**
   * Current message being edited
   * or used as a marker to load newest message as editor
   */
  editingMessageId?: string | true;

  /**
   * Value of message currently being edited
   */
  editingMessageContent?: string;
};

/**
 * List of image content types
 */
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
];

/** After a reload, only messages this fresh are still sent */
const RESEND_WITHIN = 10 * 60e3;

/** The file server couldn't be reached */
class UploadOffline extends Error {}

/**
 * What a failed send means: the message arrived after all ("sent"), it's worth
 * trying again (after some milliseconds, or whenever we're connected), or the
 * server turned it down ("failed").
 */
export function sendFailure(error: unknown): "sent" | "failed" | { retry?: number } {
  // fetch throws a TypeError when it gets no answer at all
  if (error instanceof TypeError || error instanceof UploadOffline) return {};
  let data = error;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return {}; // a proxy's error page: the server itself is down
    }
  }
  const { type, retry_after } = (data ?? {}) as { type?: string; retry_after?: number };
  // an earlier try with the same key did get through, only its answer was lost
  if (type === "DuplicateNonce") return "sent";
  if (typeof retry_after === "number") return { retry: retry_after };
  return "failed";
}

/**
 * Message drafts store
 */
export class Draft extends AbstractStore<"draft", TypeDraft> {
  /**
   * Keep track of cached files
   */
  private fileCache: Record<
    string,
    {
      file: File;
      dataUri?: string;
      dimensions?: [number, number];
      autumnId?: string;
      uploadProgress: [Accessor<number>, Setter<number>];
    }
  >;

  /**
   * Current text selection
   */
  private textSelection?: TextSelection;

  _setNodeReplacement?: Setter<readonly [string | "_focus"] | undefined>;

  /**
   * Construct store
   * @param state State
   */
  constructor(state: State) {
    super(state, "draft");
    this.fileCache = {};

    this.getFile = this.getFile.bind(this);
    this.setEditingMessageContent = this.setEditingMessageContent.bind(this);
  }

  /**
   * Hydrate external context
   */
  hydrate(): void {
    /** nothing needs to be done */
  }

  /**
   * Generate default values
   */
  default(): TypeDraft {
    return {
      drafts: {},
      outbox: {},
    };
  }

  /**
   * Validate the given data to see if it is compliant and return a compliant object
   */
  clean(input: Partial<TypeDraft>): TypeDraft {
    const drafts: TypeDraft["drafts"] = {};
    const outbox: TypeDraft["outbox"] = {};

    /**
     * Validate replies array is correct
     * @param replies Replies array
     * @returns Validity
     */
    const validateReplies = (replies?: API.ReplyIntent[]) =>
      Array.isArray(replies) &&
      replies.length &&
      !replies.find(
        (x) =>
          typeof x !== "object" ||
          typeof x.id !== "string" ||
          typeof x.mention !== "boolean",
      );

    const isFresh = (key: string) => {
      try {
        return Date.now() - decodeTime(key) < RESEND_WITHIN;
      } catch {
        return false;
      }
    };

    const messageDrafts = input.drafts;
    if (typeof messageDrafts === "object") {
      for (const channelId of Object.keys(messageDrafts)) {
        const entry = messageDrafts?.[channelId];
        const draft: DraftData = {};

        if (typeof entry?.content === "string" && entry.content) {
          draft.content = entry.content;
        }

        if (validateReplies(entry?.replies)) {
          draft.replies = entry!.replies;
        }

        if (Object.keys(draft).length) {
          drafts[channelId] = draft;
        }
      }
    }

    const pendingMessages = input.outbox;
    if (typeof pendingMessages === "object") {
      for (const channelId of Object.keys(pendingMessages)) {
        const entry = pendingMessages[channelId];
        const messages: UnsentMessage[] = [];

        if (Array.isArray(entry)) {
          for (const message of entry) {
            if (
              typeof message === "object" &&
              // failed ones are not worth bringing back
              ["sending", "waiting"].includes(message.status) &&
              typeof message.idempotencyKey === "string" &&
              isFresh(message.idempotencyKey) &&
              // files don't survive a reload, so the message wouldn't be complete
              !message.files?.length &&
              typeof message.content === "string"
            ) {
              const msg: UnsentMessage = {
                idempotencyKey: message.idempotencyKey,
                content: message.content,
                status: "waiting",
              };

              if (validateReplies(message.replies)) {
                msg.replies = message.replies;
              }

              messages.push(msg);
            }
          }
        }

        if (messages.length) outbox[channelId] = messages;
      }
    }

    return {
      drafts,
      outbox,
    };
  }

  /**
   * Get draft for a channel.
   * @param channelId Channel ID
   */
  getDraft(channelId: string): DraftData {
    return this.get().drafts[channelId] ?? {};
  }

  /**
   * Check whether a channel has a draft.
   * @param channelId Channel ID
   */
  hasDraft(channelId: string) {
    const entry = this.get().drafts[channelId];
    return entry && entry.content!.length > 0;
  }

  /**
   * Set draft for a channel.
   * @param channelId Channel ID
   * @param data Draft content
   */
  setDraft(
    channelId: string,
    data?: DraftData | ((data: DraftData) => DraftData),
  ) {
    if (typeof data === "function") {
      data = data(this.getDraft(channelId));
    }

    if (typeof data === "undefined") {
      console.info("[draft] cleared!");
      return this.clearDraft(channelId);
    }

    console.info("[draft] updated to ", data);
    this.set("drafts", channelId, data);
  }

  /**
   * Clear draft from a channel.
   * @param channelId Channel ID
   */
  clearDraft(channelId: string) {
    const files = this.getDraft(channelId)?.files ?? [];
    for (const file of files) {
      delete this.fileCache[file];
    }

    this.setDraft(channelId, {
      content: "",
      replies: [],
      files: [],
    });
  }

  /**
   * Get the draft for a channel and send it
   * @param client Client
   * @param channel Channel
   * @param existingDraft The existing draft to send
   */
  async sendDraft(client: Client, channel: Channel, existingDraft?: DraftData) {
    const { content, replies, files } =
      existingDraft ?? this.popDraft(channel.id);

    // Check if this is something we can even send
    if (!content && !files?.length) return;

    // Add message to the outbox, behind the ones that still wait
    const pending = this.getPendingMessages(channel.id);
    const queued = pending.some((entry) => entry.status === "waiting");
    const message: UnsentMessage = {
      content,
      replies,
      files,
      idempotencyKey: ulid(),
      status: queued ? "waiting" : "sending",
    };
    this.set("outbox", channel.id, [...pending, message]);

    if (queued) return this.sendWaiting(client);
    await this.trySend(client, channel, message);
  }

  /**
   * Abort controllers for in-flight message uploads, keyed by idempotencyKey
   */
  private activeUploads = new Map<string, AbortController>();

  /**
   * Try to send a message that's in the outbox
   */
  private async trySend(
    client: Client,
    channel: Channel,
    { content, replies, files, idempotencyKey }: UnsentMessage,
  ) {
    const controller = new AbortController();
    this.activeUploads.set(idempotencyKey, controller);

    try {
      const attachments = files?.length
        ? await this.upload(client, files, controller.signal)
        : [];
      if (controller.signal.aborted) return;
      await channel.sendMessage(
        // the server doesn't take an empty list of attachments
        { content, replies, ...(attachments.length ? { attachments } : {}) },
        idempotencyKey,
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      return this.settle(client, channel, idempotencyKey, error);
    } finally {
      this.activeUploads.delete(idempotencyKey);
    }
    this.retries = 0;
    this.arrived(channel, idempotencyKey);
  }

  /**
   * Upload files that aren't uploaded yet
   * @returns Attachment IDs
   */
  private async upload(client: Client, files: string[], signal?: AbortSignal) {
    const attachments: string[] = [];

    // TODO: allow individual files to be cancelled
    for (const fileId of files) {
      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }

      const { file, autumnId, uploadProgress } = this.getFile(fileId);

      // Use ID if already uploaded
      if (autumnId) {
        attachments.push(autumnId);
        continue;
      }

      // Prepare for upload
      const body = new FormData();
      body.set("file", file);

      // We have to use XMLHttpRequest because modern fetch duplex streams require QUIC or HTTP/2
      const xhr = new XMLHttpRequest();

      const id = await new Promise<string>((resolve, reject) => {
        const onAbort = () => xhr.abort();
        signal?.addEventListener("abort", onAbort, { once: true });

        xhr.upload.addEventListener("progress", (event) => {
          if (event.lengthComputable) {
            uploadProgress[1](event.loaded / event.total);
          }
        });

        xhr.addEventListener("loadend", () => {
          signal?.removeEventListener("abort", onAbort);
          if (signal?.aborted) {
            uploadProgress[1](0);
            return reject(new DOMException("Aborted", "AbortError"));
          }
          if (xhr.status === 200 && xhr.response?.id) {
            uploadProgress[1](1);
            return resolve(xhr.response.id);
          }
          uploadProgress[1](0);
          // no answer, or a server that is restarting
          if (!xhr.status || xhr.status >= 502) reject(new UploadOffline());
          else reject(xhr.response ?? {});
        });

        xhr.open(
          "POST",
          `${client.configuration!.features.autumn.url}/attachments`,
          true,
        );

        const [authHeader, authHeaderValue] = client.authenticationHeader;
        xhr.setRequestHeader(authHeader, authHeaderValue);
        xhr.responseType = "json";

        xhr.send(body);
      });

      attachments.push(id);
      if (this.fileCache[fileId]) {
        this.fileCache[fileId].autumnId = id;
      }
    }

    return attachments;
  }

  /**
   * Decide what happens to a message that didn't get through
   */
  private settle(
    client: Client,
    channel: Channel,
    idempotencyKey: string,
    error: unknown,
  ) {
    const result = sendFailure(error);
    if (result === "sent") return this.arrived(channel, idempotencyKey);

    this.setStatus(
      channel.id,
      idempotencyKey,
      result === "failed" ? "failed" : "waiting",
    );
    if (result !== "failed") {
      this.retryLater(
        client,
        result.retry ?? Math.min(30e3, 2e3 * 2 ** this.retries++),
      );
    }
  }

  private setStatus(
    channelId: string,
    idempotencyKey: string,
    status: UnsentMessage["status"],
  ) {
    this.set(
      "outbox",
      channelId,
      this.getPendingMessages(channelId).map((entry) =>
        entry.idempotencyKey === idempotencyKey ? { ...entry, status } : entry,
      ),
    );
  }

  /**
   * A message got through: forget it and its files
   */
  private arrived(channel: Channel, idempotencyKey: string) {
    const files = this.getPendingMessages(channel.id).find(
      (entry) => entry.idempotencyKey === idempotencyKey,
    )?.files;
    this.cancelSend(channel, idempotencyKey);
    for (const file of files ?? []) this.removeFile(channel.id, file);
  }

  private retries = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private sendingWaiting = false;

  private retryLater(client: Client, delay: number) {
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.sendWaiting(client), delay);
  }

  /**
   * Send everything that waits for a connection, oldest first. Runs when we
   * connect again, and now and then while something still waits.
   * @param client Client
   */
  async sendWaiting(client: Client) {
    if (this.sendingWaiting || !client.ready()) return;
    this.sendingWaiting = true;
    clearTimeout(this.retryTimer);

    try {
      for (const channelId of Object.keys(this.get().outbox)) {
        const next = () =>
          this.getPendingMessages(channelId).find(
            (entry) => entry.status === "waiting",
          );

        for (let message = next(); message; message = next()) {
          const { idempotencyKey } = message;
          const channel = client.channels.get(channelId);
          if (!channel) {
            // left the server, or it's gone
            this.set("outbox", channelId, []);
            break;
          }

          this.setStatus(channelId, idempotencyKey, "sending");
          await this.trySend(client, channel, message);

          // still no luck, and the rest won't have any either
          if (next()?.idempotencyKey === idempotencyKey) return;
        }
      }
    } finally {
      this.sendingWaiting = false;
    }
  }

  /**
   * Forget everything unsent, so the next account can't send it
   */
  clearOutbox() {
    clearTimeout(this.retryTimer);
    for (const controller of this.activeUploads.values()) controller.abort();
    this.activeUploads.clear();
    for (const channelId of Object.keys(this.get().outbox))
      this.set("outbox", channelId, []);
  }

  /**
   * Drop messages the server turned down
   * @param channelId Channel ID
   */
  clearFailed(channelId: string) {
    const pending = this.getPendingMessages(channelId);
    const left = pending.filter((entry) => entry.status !== "failed");
    if (left.length === pending.length) return;
    for (const entry of pending) {
      if (entry.status === "failed") {
        for (const file of entry.files ?? []) this.deleteFile(file);
      }
    }
    this.set("outbox", channelId, left);
  }

  /**
   * Remove required objects for sending a new message
   * @param channelId Channel ID
   * @returns Object with all required data
   */
  popDraft(channelId: string) {
    const { content, replies, files } = this.getDraft(channelId);

    this.setDraft(channelId, {
      content: "",
      replies: [],
      files: files?.splice(CONFIGURATION.MAX_ATTACHMENTS),
    });

    return {
      content,
      replies,
      files: files?.slice(0, CONFIGURATION.MAX_ATTACHMENTS),
    };
  }

  /**
   * Retry sending a message in a channel
   * @param client Client
   * @param channel Channel
   * @param idempotencyKey Idempotency key
   */
  retrySend(client: Client, channel: Channel, idempotencyKey: string) {
    batch(() => {
      const draft = this.get().outbox[channel.id].find(
        (entry) => entry.idempotencyKey === idempotencyKey,
      );
      if (!draft) return;
      // this one keeps its key, in case it did arrive and only the answer got lost
      if (draft.status === "waiting") return void this.sendWaiting(client);

      this.cancelSend(channel, idempotencyKey);
      this.sendDraft(client, channel, draft);
    });
  }

  /**
   * Cancel sending a message in a channel
   * @param channel Channel
   * @param idempotencyKey Idempotency key
   */
  cancelSend(channel: Channel, idempotencyKey: string) {
    this.activeUploads.get(idempotencyKey)?.abort();
    this.activeUploads.delete(idempotencyKey);

    const pending = this.getPendingMessages(channel.id);
    const target = pending.find(
      (entry) => entry.idempotencyKey === idempotencyKey,
    );
    this.set(
      "outbox",
      channel.id,
      pending.filter((entry) => entry.idempotencyKey !== idempotencyKey),
    );
    for (const file of target?.files ?? []) this.deleteFile(file);
  }

  /**
   * Get all pending messages
   * @param channelId Channel Id
   * @returns Pending messages
   */
  getPendingMessages(channelId: string) {
    return this.get().outbox[channelId] ?? [];
  }

  /**
   * Set the current text selection
   * @param channelId Channel Id
   * @param start Start index
   * @param end End index
   */
  setSelection(channelId: string, start: number, end: number) {
    this.textSelection = {
      channelId,
      start,
      end,
    };
  }

  /**
   * Insert text into the current selection
   * @param string Text
   */
  insertText(string: string) {
    if (this.textSelection) {
      const content = this.getDraft(this.textSelection.channelId).content ?? "";
      const startStr = content.slice(0, this.textSelection.start);
      const endStr = content.slice(this.textSelection.end, content.length);

      this.setDraft(this.textSelection.channelId, (draft) => ({
        ...draft,
        content: startStr + string + endStr,
      }));

      const pasteEndIdx = startStr.length + string.length;
      this.textSelection = {
        ...this.textSelection,
        start: pasteEndIdx,
        end: pasteEndIdx,
      };
    }
  }

  /**
   * Reset and clear all drafts.
   */
  reset() {
    this.set("drafts", {});
  }

  /**
   * Add a reply to the given message
   * @param message Message
   * @param selfId Own user ID
   */
  addReply(message: Message, selfId: string) {
    this._setNodeReplacement?.(["_focus"]);

    // Ignore if reply already exists
    if (
      this.getDraft(message.channelId).replies?.find(
        (reply) => reply.id === message.id,
      )
    ) {
      return;
    }

    if (
      (this.getDraft(message.channelId).replies?.length ?? 0) >=
      CONFIGURATION.MAX_REPLIES
    ) {
      return;
    }

    // We should not mention ourselves, otherwise use previous mention state
    const preference = this.state.notifications.alerts(message.server?.id).reply;
    const shouldMention = !message.systemMessage && message.authorId !== selfId &&
      (preference ? preference === "yes" : this.state.layout.getSectionState(LAYOUT_SECTIONS.MENTION_REPLY));

    // Update the draft with new reply
    this.setDraft(message.channelId, (data) => ({
      replies: [
        ...(data.replies ?? []),
        {
          id: message.id,
          mention: shouldMention,
        },
      ],
    }));
  }

  /**
   * Toggle reply mention
   *
   * This has a side-effect of updating the MENTION_REPLY section state!
   * @param channelId Channel ID
   * @param messageId Message ID
   */
  toggleReplyMention(channelId: string, messageId: string) {
    this.setDraft(channelId, (data) => ({
      replies: data.replies?.map((reply) => {
        if (reply.id === messageId) {
          // Save current mention reply state as new default
          this.state.layout.setSectionState(
            LAYOUT_SECTIONS.MENTION_REPLY,
            !reply.mention,
          );

          return { ...reply, mention: !reply.mention };
        }

        return reply;
      }),
    }));
  }

  /**
   * Remove a reply by message ID from a channel draft
   * @param channelId Channel ID
   * @param messageId Message ID
   */
  removeReply(channelId: string, messageId: string) {
    this.setDraft(channelId, (data) => ({
      replies: data.replies?.filter((reply) => reply.id !== messageId),
    }));
  }

  /**
   * Add a file to a draft
   * @param channelId Channel ID
   * @param file File to add
   */
  async addFile(channelId: string, file: File) {
    const id = insecureUniqueId();
    this.fileCache[id] = {
      file,
      dataUri: ALLOWED_IMAGE_TYPES.includes(file.type)
        ? URL.createObjectURL(file)
        : undefined,
      // we know what we're doing here...
      // eslint-disable-next-line solid/reactivity
      uploadProgress: createSignal(0),
    };

    if (this.fileCache[id].dataUri) {
      await new Promise((resolve, reject) => {
        const image = new Image();

        image.onload = () => {
          this.fileCache[id].dimensions = [image.width, image.height];
          resolve(void 0);
        };

        image.onerror = reject;
        image.src = this.fileCache[id].dataUri!;
      })
        // ignore errors
        .catch(() => {});
    }

    this.setDraft(channelId, (data) => ({
      files: [...(data.files ?? []), id],
    }));
  }

  /**
   * Delete a file from cache
   * @param fileId File ID
   */
  private deleteFile(fileId: string) {
    const file = this.fileCache[fileId];
    if (file?.dataUri) {
      URL.revokeObjectURL(file.dataUri);
    }

    delete this.fileCache[fileId];
  }

  /**
   * Remove a file from a draft
   * @param channelId Channel ID
   * @param fileId File ID
   */
  removeFile(channelId: string, fileId: string) {
    this.deleteFile(fileId);
    this.setDraft(channelId, (data) => ({
      files: data.files?.filter((entry) => entry !== fileId),
    }));
  }

  /**
   * Get cache File by its ID
   * @param fileId File ID
   * @returns Cached File
   */
  getFile(fileId: string) {
    return this.fileCache[fileId];
  }

  /**
   * Whether additional elements (attachment/reply) are present
   * @param channelId Channel ID
   * @returns Whether information is present
   */
  hasAdditionalElements(channelId: string): boolean {
    const draft = this.getDraft(channelId);
    return !!(draft.replies?.length || draft.files?.length);
  }

  /**
   * Remove additional information from a draft (file or reply)
   * @param channelId Channel ID
   * @returns Whether information was removed
   */
  popFromDraft(channelId: string): boolean {
    const draft = this.getDraft(channelId);

    if (draft.replies?.length) {
      this.setDraft(channelId, {
        replies: draft.replies.slice(0, draft.replies.length - 1),
      });

      return true;
    }

    if (draft.files?.length) {
      this.setDraft(channelId, {
        files: draft.files.slice(0, draft.files.length - 1),
      });

      return true;
    }

    return false;
  }

  /**
   * Set message ID
   * @param message Message ID
   */
  setEditingMessage(message: Message | true | undefined) {
    batch(() => {
      if (message instanceof Message)
        this.set("editingMessageContent", message.content);
      else this.set("editingMessageContent", undefined);

      this.set(
        "editingMessageId",
        message instanceof Message ? message.id : message,
      );
    });
  }

  /**
   * Set editing message content
   * @param content Content
   */
  setEditingMessageContent(content: string) {
    this.set("editingMessageContent", content);
  }

  /**
   * Message that is currently being edited
   */
  get editingMessageId() {
    return this.get().editingMessageId;
  }

  /**
   * Message edit content
   */
  get editingMessageContent() {
    return this.get().editingMessageContent;
  }
}
