import { createSignal } from "solid-js";

/** Something kept for the composer's Media tab */
export interface SavedMedia {
  id: string;
  url: string;
  kind: "image" | "video" | "audio" | "gif";
  name: string | null;
  width: number | null;
  height: number | null;
  at: string;
}

const [media, setMedia] = createSignal<SavedMedia[]>();
let loading: Promise<void> | undefined;

async function call<T>(path: string, token: string | undefined, body: Record<string, unknown> = {}) {
  const res = await fetch(`/api/social/public/media/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

/** Saved media, loaded once per session */
export function savedMedia(token: string | undefined) {
  if (!media() && !loading) {
    loading = call<{ media: SavedMedia[] }>("list", token)
      .then((r) => {
        setMedia(r.media);
      })
      .catch(() => {
        setMedia([]);
      })
      .finally(() => (loading = undefined));
  }
  return media;
}

export const isSaved = (url?: string) => !!url && !!media()?.some((m) => m.url === url);

/** Kind of a file from its mime type and name */
export function mediaKind(mime?: string, name?: string): SavedMedia["kind"] | undefined {
  const m = (mime ?? "").toLowerCase();
  if (m === "image/gif" || /\.gif$/i.test(name ?? "")) return "gif";
  if (m.startsWith("image/")) return "image";
  if (m.startsWith("video/")) return "video";
  if (m.startsWith("audio/")) return "audio";
  return undefined;
}

export async function saveMedia(
  token: string | undefined,
  item: Omit<SavedMedia, "id" | "at">,
): Promise<void> {
  const { id } = await call<{ id: string }>("save", token, item);
  setMedia((list) => [{ ...item, id, at: new Date().toISOString() }, ...(list ?? []).filter((m) => m.id !== id)]);
}

export async function removeMedia(token: string | undefined, id: string): Promise<void> {
  setMedia((list) => (list ?? []).filter((m) => m.id !== id));
  await call("remove", token, { id });
}

/** Save if missing, remove if saved */
export async function toggleSaved(token: string | undefined, item: Omit<SavedMedia, "id" | "at">) {
  const found = media()?.find((m) => m.url === item.url);
  if (found) await removeMedia(token, found.id);
  else await saveMedia(token, item);
  return !found;
}
