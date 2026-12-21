import type { Channel, Client } from "stoat.js";

/** Asks the header to open the new-thread form (from the composer's + menu) */
export const NEW_THREAD_EVENT = "gangio:new-thread";

/**
 * Threads are channels the server keeps out of the categories. Their
 * description reads "gangio:thread|<parent>|<creator>|<flags>", flags being
 * c (closed), l (locked) and p (private). Public threads are text channels in
 * the server; private ones are groups whose recipients are the members.
 */
export interface ThreadInfo {
  parent: string;
  creator: string;
  closed: boolean;
  locked: boolean;
  private: boolean;
}

const THREAD = /^gangio:thread\|([0-9A-Z]{26})\|([0-9A-Z]{26})\|([a-z]*)$/;

export function threadInfo(channel?: Channel | { description?: string }): ThreadInfo | undefined {
  const m = THREAD.exec(channel?.description ?? "");
  return m
    ? { parent: m[1], creator: m[2], closed: m[3].includes("c"), locked: m[3].includes("l"), private: m[3].includes("p") }
    : undefined;
}

export const isThread = (channel?: Channel) => !!threadInfo(channel);

/** Threads hanging off a channel (private ones you're in too), newest first */
export function threadsOf(parent: Channel, includeClosed = false, client?: Client): Channel[] {
  const groups = client ? [...client.channels.values()].filter((c) => c.type === "Group") : [];
  return [...(parent.server?.channels ?? []), ...groups]
    .filter((c) => {
      const t = threadInfo(c);
      return t && t.parent === parent.id && (includeClosed || !t.closed);
    })
    .sort((a, b) => (b.lastMessageId ?? b.id).localeCompare(a.lastMessageId ?? a.id));
}

/** The parent channel of a thread */
export const threadParent = (channel: Channel | undefined, client: Client) => {
  const info = threadInfo(channel);
  return info ? client.channels.get(info.parent) : undefined;
};

/** The server a thread belongs to (private threads have none of their own) */
export const threadServerId = (channel: Channel, client: Client) =>
  channel.serverId ?? threadParent(channel, client)?.serverId;

/** Link to a thread, inside its server */
export const threadHref = (channel: Channel, client: Client) =>
  `/server/${threadServerId(channel, client)}/channel/${channel.id}`;

export interface ThreadStat {
  id: string;
  parent: string;
  creator: string;
  at: string;
  count: number;
  last: string | null;
  joined: boolean;
  private: boolean;
  /** private threads only */
  name?: string;
  closed?: boolean;
  locked?: boolean;
  members?: number;
  /** a private thread a moderator can see but isn't in yet */
  joinable?: boolean;
}

export interface ThreadPerms {
  create: boolean;
  private: boolean;
  manage: boolean;
}

async function call<T>(path: string, token: string | undefined, body: Record<string, unknown>) {
  const res = await fetch(`/api/social/public/thread/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    throw new Error(data?.error ?? (res.status === 401
      ? "Your session expired. Sign in again."
      : "Threads are unavailable right now. Try again shortly."));
  }
  return data as T;
}

export const createThread = (
  token: string | undefined,
  parent: string,
  name: string,
  opts: { private?: boolean; members?: string[] } = {},
) => call<{ id: string }>("create", token, { parent, name, ...opts });

export const updateThread = (
  token: string | undefined,
  id: string,
  patch: { name?: string; closed?: boolean; locked?: boolean },
) => call<{ ok: true }>("update", token, { id, ...patch });

export const deleteThread = (token: string | undefined, id: string) => call<{ ok: true }>("delete", token, { id });

export const listThreads = (token: string | undefined, server: string) =>
  call<{ threads: ThreadStat[]; perms: ThreadPerms }>("list", token, { server });

export const threadPerms = (token: string | undefined, server: string) => call<ThreadPerms>("perms", token, { server });

export const joinThread = (token: string | undefined, id: string) => call<{ ok: true }>("join", token, { id });
export const leaveThread = (token: string | undefined, id: string) => call<{ ok: true }>("leave", token, { id });
export const addToThread = (token: string | undefined, id: string, users: string[]) =>
  call<{ ok: true; added: string[] }>("add", token, { id, users });
export const removeFromThread = (token: string | undefined, id: string, user: string) =>
  call<{ ok: true }>("remove", token, { id, user });
export const threadMembers = (token: string | undefined, id: string) =>
  call<{ members: string[]; creator: string; private: boolean }>("members", token, { id });
export const deleteMyThreadMessages = (token: string | undefined, id: string) =>
  call<{ ok: true; deleted: number }>("purge-mine", token, { id });

export type ThreadRoleSettings = Record<string, ThreadPerms>;
export const threadSettings = (token: string | undefined, server: string) =>
  call<{ roles: ThreadRoleSettings }>("settings", token, { server }).then((r) => r.roles);
export const saveThreadSettings = (token: string | undefined, server: string, roles: ThreadRoleSettings) =>
  call<{ ok: true }>("settings/save", token, { server, roles });

/** Threads you've posted in this session, so the first send joins only once */
const joinedOnPost = new Set<string>();
export function joinOnPost(token: string | undefined, channel: Channel) {
  const info = threadInfo(channel);
  if (!info || info.private || joinedOnPost.has(channel.id)) return;
  joinedOnPost.add(channel.id);
  joinThread(token, channel.id).catch(() => joinedOnPost.delete(channel.id));
}

export type ForumOptions = { tags:string[]; hideDownloads:boolean; archiveHours:number };
export function forumOptions(token:string|undefined, channel:string, options?:ForumOptions) {
  return call<ForumOptions>("options", token, {channel, options});
}
