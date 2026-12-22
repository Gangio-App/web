import { Show, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useVoice } from "@revolt/rtc";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { pendingUpdate } from "./serviceWorkerInterface";

const BUILD: string | undefined = import.meta.env.VITE_GANGIO_BUILD;
const CHECK_EVERY = 3 * 60e3;
const RELOADED_AT = "gangio:reloaded-for-update";

/**
 * Throw away the service worker and its caches, then load the page fresh:
 * what Ctrl+Shift+R does, from a button.
 */
async function hardReload() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
    if ("caches" in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
  } catch {
    // reload anyway
  }
  location.reload();
}

/**
 * "A new version is ready" pill: polls /version.json and shows up when the
 * server has a newer build than the one running here.
 */
export function UpdatePrompt() {
  const [next, setNext] = createSignal<string>();
  const [hidden, setHidden] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const voice = useVoice();

  async function check() {
    if (!BUILD || document.visibilityState === "hidden") return;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { version?: string; build?: string; number?: string };
      if (data.build && data.build !== BUILD) {
        setNext(`${data.version ?? ""}${data.number ? ` · build ${data.number}` : ""}`);
      }
    } catch {
      // offline, try later
    }
  }

  /**
   * A deploy removes the old build's files, so a page this tab hasn't opened yet
   * can no longer load: it would stay blank. Load the new build instead, but
   * never hang up a call for it, and don't loop if the file is really missing.
   */
  function outdated() {
    const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
    if (voice?.channel() || Date.now() - last < 60e3) {
      setHidden(false);
      setNext((n) => n ?? "");
      check();
      return;
    }
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
    hardReload();
  }

  onMount(() => {
    if (!import.meta.env.PROD) return;
    window.addEventListener("vite:preloadError", outdated);
    onCleanup(() => window.removeEventListener("vite:preloadError", outdated));
    const first = setTimeout(check, 20e3);
    const timer = setInterval(check, CHECK_EVERY);
    const visible = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", visible);
    onCleanup(() => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    });
  });

  const show = () => !hidden() && (next() !== undefined || !!pendingUpdate());

  return (
    <Show when={show()}>
      <Portal>
        <Pill role="status">
          <span class="ico">
            <Symbol size={20}>system_update_alt</Symbol>
          </span>
          <span class="text">
            <strong>
              <Show when={next()} fallback={<Trans>A new version of Gangio is ready</Trans>}>
                <Trans>Gangio {next()} is ready</Trans>
              </Show>
            </strong>
            <span>
              <Trans>Update to get the latest fixes.</Trans>
            </span>
          </span>
          <button
            class="go"
            disabled={busy()}
            onClick={() => {
              setBusy(true);
              hardReload();
            }}
          >
            <Show when={busy()} fallback={<Trans>Update</Trans>}>
              <Trans>Updating…</Trans>
            </Show>
          </button>
          <button class="later" aria-label="Later" onClick={() => setHidden(true)}>
            <Symbol size={18}>close</Symbol>
          </button>
        </Pill>
      </Portal>
    </Show>
  );
}

const Pill = styled("div", {
  base: {
    position: "fixed",
    left: 0,
    right: 0,
    bottom: "24px",
    width: "fit-content",
    margin: "0 auto",
    zIndex: 1000,
    display: "flex",
    alignItems: "center",
    gap: "12px",
    maxWidth: "calc(100vw - 24px)",
    padding: "10px 10px 10px 12px",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 18px 44px -14px rgba(0, 0, 0, 0.7), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
    animation: "gangioFadeUp 0.25s cubic-bezier(.22,1,.36,1)",
    "& .ico": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "38px",
      height: "38px",
      borderRadius: "12px",
      color: "#fff",
      background: "#7C5CFF",
    },
    "& .text": { display: "flex", flexDirection: "column", gap: "1px", minWidth: 0 },
    "& .text strong": { fontSize: "14.5px", fontWeight: 800 },
    "& .text span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .go": {
      flexShrink: 0,
      height: "36px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "#fff",
      background: "#7C5CFF",
      _hover: { filter: "brightness(1.08)" },
      _disabled: { opacity: 0.6, cursor: "default" },
    },
    "& .later": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "9px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "none",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    },
  },
});
