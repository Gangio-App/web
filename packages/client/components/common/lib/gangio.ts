import { createSignal } from "solid-js";

/**
 * Official message sent by Gangio staff from the admin panel.
 * Shown in the Inbox "Unreads" tab with an Official badge.
 */
export interface OfficialMessage {
  id: string;
  title: string;
  body: string;
  created_at: string;
  read: boolean;
}

/**
 * Changelog post published from the admin panel.
 */
export interface RemoteChangelogPost {
  id: string;
  title: string;
  body: string;
  icon?: string;
  image?: string;
  link?: string;
  popup?: boolean;
  date: string;
}

const [messages, setMessages] = createSignal<OfficialMessage[]>([]);

/** All official messages for the current user (newest first). */
export const officialMessages = messages;

/** Official messages the user hasn't read yet. */
export const unreadOfficialMessages = () => messages().filter((m) => !m.read);

/**
 * Fetch official messages for the logged-in user.
 * @param token Session token
 */
export async function refreshOfficialMessages(token?: string) {
  if (!token) return;
  try {
    const res = await fetch("/api/inbox/public/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) return;
    const data = (await res.json()) as { messages: OfficialMessage[] };
    setMessages(data.messages ?? []);
  } catch {
    // ignore network errors, the inbox just won't show official messages
  }
}

/**
 * Mark official messages as read (all of them when ids is omitted).
 * @param token Session token
 * @param ids Message ids
 */
export async function markOfficialMessagesRead(token?: string, ids?: string[]) {
  if (!token) return;
  setMessages((list) =>
    list.map((m) => (!ids || ids.includes(m.id) ? { ...m, read: true } : m)),
  );
  try {
    await fetch("/api/inbox/public/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ids ? { token, ids } : { token }),
    });
  } catch {
    // ignore
  }
}

/**
 * Fetch published changelog posts (newest first).
 */
export async function fetchChangelogPosts(): Promise<RemoteChangelogPost[]> {
  try {
    const res = await fetch("/api/changelog/public");
    if (!res.ok) return [];
    const data = (await res.json()) as { posts: RemoteChangelogPost[] };
    return data.posts ?? [];
  } catch {
    return [];
  }
}

/**
 * The official Gangio account (sends announcements as DMs). Shown with an
 * "Official" tag instead of the usual bot tag.
 */
export const OFFICIAL_ACCOUNT_ID = "01M9AS91MM8RV0Y6VD9SNDQC4B";
