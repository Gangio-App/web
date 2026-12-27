import { CONFIGURATION } from "@revolt/common";

interface VoiceNode {
  name: string;
  public_url: string;
}

const CACHE_MS = 30_000;
let cached: { at: number; name: string } | undefined;

/** Warm up TLS and fetch coarse host pressure in parallel with measuring RTT.
 * Legacy nodes and restrictive proxies fall back to latency alone. */
async function rtt(node: VoiceNode): Promise<number> {
  const url = node.public_url.replace(/^ws/, "http").replace(/\/?$/, "/");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    // first request warms up DNS/TLS, the second is the one we time
    await fetch(url, { mode: "no-cors", cache: "no-store", signal: ctrl.signal });
    const start = performance.now();
    const response = await fetch(url + "gangio-load", { credentials: "omit", cache: "no-store", signal: ctrl.signal })
      .catch(() => undefined);
    const ms = performance.now() - start;
    if (!response?.ok) return ms;
    const data = await response.json().catch(() => undefined);
    const pressure = data?.pressure;
    if (!Number.isFinite(pressure) || pressure < 0 || pressure > 1) return ms;
    // Keep nearby nodes attractive until capacity gets tight.
    return ms + 240 * Math.max(0, (pressure - 0.6) / 0.4) ** 2;
  } catch {
    return Number.POSITIVE_INFINITY;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Pick the voice server closest to this user. With one node this is instant.
 * Calls that already exist stay on their node (the API decides that), so this
 * only matters for whoever starts a call.
 */
let nodeList: Promise<VoiceNode[]> | undefined;
const listNodes = () =>
  (nodeList ??= fetch(CONFIGURATION.DEFAULT_API_URL)
    .then((r) => r.json())
    .then((d) => (d?.features?.livekit?.nodes ?? []) as VoiceNode[])
    .catch(() => {
      nodeList = undefined;
      return [];
    }));

export async function pickVoiceNode(): Promise<string> {
  const nodes = await listNodes();
  if (!nodes?.length) return "worldwide";
  if (nodes.length === 1) return nodes[0].name;
  if (cached && Date.now() - cached.at < CACHE_MS && nodes.some((n) => n.name === cached!.name)) return cached.name;

  const times = await Promise.all(nodes.map(async (n) => ({ name: n.name, ms: await rtt(n) })));
  times.sort((a, b) => a.ms - b.ms);
  const best = Number.isFinite(times[0].ms) ? times[0].name : nodes[0].name;
  cached = { at: Date.now(), name: best };
  return best;
}

/** Public URL of a voice node by name (used when we're moved to another channel) */
export async function nodeUrl(name: string): Promise<string | undefined> {
  const nodes = await listNodes();
  return nodes.find((n) => n.name === name)?.public_url ?? nodes[0]?.public_url;
}
