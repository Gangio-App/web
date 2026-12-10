import { createSignal } from "solid-js";

/**
 * Message requests: DMs from people who aren't your friends that you haven't
 * answered yet. The server decides what counts; we keep a copy and refresh it.
 */
export interface MessageRequest {
  channel: string;
  user: { id: string; username: string; discriminator: string; display_name: string | null };
  at: number;
  mutual_servers: number;
  ignored: boolean;
  /** Looks like spam (or you reported it) */
  spam?: boolean;
  /** You reported it as spam */
  reported?: boolean;
  /** Why it looks like spam: flagged, new_account, links, mass_dm, reported */
  reasons?: string[];
}

const [data, setData] = createSignal<{ enabled: boolean; requests: MessageRequest[]; accepted: Set<string> }>({
  enabled: true,
  requests: [],
  accepted: new Set(),
});

let token: string | undefined;
let timer: ReturnType<typeof setInterval> | undefined;
let inflight: Promise<void> | undefined;

async function call(path: string, body: Record<string, unknown> = {}) {
  const res = await fetch(`/api/social/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error ?? "Request failed");
  return out;
}

/** Fetch the latest list (deduplicated while one is running) */
export function refreshMessageRequests() {
  if (!token) return Promise.resolve();
  inflight ??= call("dmreq/list")
    .then((d) => {
      setData({ enabled: d.enabled !== false, requests: d.requests ?? [], accepted: new Set(d.accepted ?? []) });
    })
    .catch(() => void 0)
    .finally(() => (inflight = undefined));
  return inflight;
}

/** Start keeping the list fresh for this session */
export function startMessageRequests(sessionToken: string | undefined) {
  token = sessionToken;
  clearInterval(timer);
  if (!token) return;
  refreshMessageRequests();
  timer = setInterval(refreshMessageRequests, 60_000);
}

/** Requests waiting for an answer */
export const messageRequests = () => (data().enabled ? data().requests.filter((r) => !r.ignored && !r.spam) : []);
/** Requests you ignored */
export const ignoredRequests = () => (data().enabled ? data().requests.filter((r) => r.ignored && !r.spam) : []);
/** Requests that look like spam, or that you reported */
export const spamRequests = () => data().requests.filter((r) => r.spam);

/** Channels to keep out of the main DM list */
export const isRequestChannel = (channelId: string) =>
  data().requests.some((r) => r.channel === channelId && (data().enabled || r.spam));

/** A DM we already know is a normal conversation */
export const isAcceptedChannel = (channelId: string) => data().accepted.has(channelId);

export const messageRequestsEnabled = () => data().enabled;

async function setState(channel: string, state: "accepted" | "ignored" | "spam") {
  // update locally first so the UI moves right away
  setData((d) => ({
    ...d,
    requests:
      state === "accepted"
        ? d.requests.filter((r) => r.channel !== channel)
        : d.requests.map((r) =>
            r.channel === channel ? { ...r, ignored: true, ...(state === "spam" ? { spam: true, reported: true } : {}) } : r,
          ),
    accepted: state === "accepted" ? new Set([...d.accepted, channel]) : d.accepted,
  }));
  try {
    await call("dmreq/set", { channel, state });
  } finally {
    refreshMessageRequests();
  }
}

export const acceptRequest = (channel: string) => setState(channel, "accepted");
export const ignoreRequest = (channel: string) => setState(channel, "ignored");
/** Report as spam: moves it to the spam folder and sends a report to the Gangio team */
export const reportSpam = (channel: string) => setState(channel, "spam");
