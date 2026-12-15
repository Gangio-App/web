import type { Channel } from "stoat.js";

/**
 * Threads are text channels the server keeps out of the categories. Their
 * description reads "gangio:thread|<parent>|<creator>|<flags>", flags being
 * c (closed) and l (locked).
 */
export interface ThreadInfo {
  parent: string;
  creator: string;
  closed: boolean;
  locked: boolean;
}

const THREAD = /^gangio:thread\|([0-9A-Z]{26})\|([0-9A-Z]{26})\|([a-z]*)$/;

export function threadInfo(channel?: Channel | { description?: string }): ThreadInfo | undefined {
  const m = THREAD.exec(channel?.description ?? "");
  return m ? { parent: m[1], creator: m[2], closed: m[3].includes("c"), locked: m[3].includes("l") } : undefined;
}

export const isThread = (channel?: Channel) => !!threadInfo(channel);

/** Threads hanging off a channel, open ones first then newest */
export function threadsOf(parent: Channel, includeClosed = false): Channel[] {
  return (parent.server?.channels ?? [])
    .filter((c) => {
      const t = threadInfo(c);
      return t && t.parent === parent.id && (includeClosed || !t.closed);
    })
    .sort((a, b) => (b.lastMessageId ?? b.id).localeCompare(a.lastMessageId ?? a.id));
}

export interface ThreadStat {
  id: string;
  parent: string;
  creator: string;
  at: string;
  count: number;
  last: string | null;
  joined: boolean;
}

async function call<T>(path: string, token: string | undefined, body: Record<string, unknown>) {
  const res = await fetch(`/api/social/public/thread/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
}

export const createThread = (token: string | undefined, parent: string, name: string, message?: string) =>
  call<{ id: string }>("create", token, { parent, name, message });

export const updateThread = (
  token: string | undefined,
  id: string,
  patch: { name?: string; closed?: boolean; locked?: boolean },
) => call<{ ok: true }>("update", token, { id, ...patch });

export const deleteThread = (token: string | undefined, id: string) => call<{ ok: true }>("delete", token, { id });

export const listThreads = (token: string | undefined, server: string) =>
  call<{ threads: ThreadStat[] }>("list", token, { server }).then((r) => r.threads);
