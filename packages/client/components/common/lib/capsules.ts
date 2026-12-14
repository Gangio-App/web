/**
 * Time capsules: a message that unlocks at a set time. The text stays on the
 * server (admin panel) until then; the chat message only carries the marker.
 */

/** Time capsule message marker */
export const CAPSULE_MESSAGE = /^gangio:capsule\/([a-f0-9]{16})$/;

export type Capsule = {
  id: string;
  author: string;
  created: string;
  unlock_at: string;
  unlocked: boolean;
  text?: string;
};

async function call<T>(path: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/capsule/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

export const createCapsule = (token: string | undefined, channel: string, text: string, unlockAt: Date) =>
  call<{ id: string }>("create", { token, channel, text, unlock_at: unlockAt.toISOString() });

export const fetchCapsule = (token: string | undefined, id: string) => call<Capsule>("get", { token, id });
