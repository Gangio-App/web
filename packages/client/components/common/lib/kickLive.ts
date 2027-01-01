import { createEffect, createSignal, onCleanup } from "solid-js";
import { useState } from "@revolt/state";
import { kickBase, kickPost } from "./kick";

// Virtualized member rows share one poll and unregister as they scroll away.
const visible = new Map<string,number>();
const [live, setLive] = createSignal(new Set<string>());
let timer: number | undefined, currentToken = "", running = false, enabled: boolean | undefined;
function schedule(delay: number) {
  if (timer !== undefined || running || !visible.size || !currentToken) return;
  timer = window.setTimeout(refresh, delay);
}
async function refresh() {
  timer = undefined;
  if (document.hidden) return;
  const token = currentToken;
  running = true;
  try {
    if (enabled === undefined) enabled = (await (await fetch(kickBase + "/config")).json()).enabled === true;
    if (!enabled) return;
    const ids = [...visible.keys()];
    const next = new Set<string>();
    for (let i=0; i<ids.length; i+=200) {
      const result = await kickPost("/live", {token, ids:ids.slice(i,i+200)});
      for (const id of result.ids) next.add(id);
    }
    if (currentToken === token) setLive(next);
  } catch {
    setLive(new Set<string>());
  } finally {
    running = false;
    schedule(enabled === false ? 300000 : 30000);
    if (enabled === false) enabled = undefined;
  }
}
function resume() {
  if (!document.hidden) {
    clearTimeout(timer);
    timer = undefined;
    schedule(200);
  }
}
export function useKickLive(id: () => string | undefined) {
  const state = useState();
  createEffect(() => {
    const user = id(), token = state.auth.getSession()?.token;
    if (!user || !token) return;
    if (!visible.size) document.addEventListener("visibilitychange", resume);
    currentToken = token;
    visible.set(user, (visible.get(user) ?? 0)+1);
    schedule(300);
    onCleanup(() => {
      const count = visible.get(user) ?? 0;
      if (count > 1) visible.set(user,count-1);
      else visible.delete(user);
      if (!visible.size) {
        clearTimeout(timer);
        timer = undefined;
        currentToken = "";
        setLive(new Set<string>());
        document.removeEventListener("visibilitychange",resume);
      }
    });
  });
  return () => live().has(id() ?? "");
}
