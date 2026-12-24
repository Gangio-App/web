import { createEffect, onCleanup, onMount } from "solid-js";

import { activityFor, setMyActivity } from "@revolt/common/lib/gangio";
import { isClick, keybind, setGlobalBound } from "@revolt/common/lib/keybinds";
import { pttPress, pttRelease, setPttReleaseDelay } from "@revolt/common/lib/ptt";
import { shareGameEnabled as share, shareRobloxEnabled as shareRoblox } from "@revolt/common/lib/shareGame";
import { useClient } from "@revolt/client";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";

declare global {
  interface Window {
    gangioGames?: {
      ask(): void;
      enable(on: boolean): void;
      onChange(cb: (game: string | null) => void): () => void;
      /** desktop 1.6 and up */
      enableDetail?(on: boolean): void;
      onDetail?(cb: (detail: string | null) => void): () => void;
    };
    gangioHotkeys?: {
      set(bindings: Record<string, string>): Promise<string[]>;
      onTrigger(cb: (id: string) => void): () => void;
    };
    gangioPtt?: {
      supported: boolean;
      set(key: string | null): void;
      onChange(cb: (held: boolean) => void): () => void;
    };
  }
}

/**
 * Glue between the desktop app and the web client: the game detected on this
 * computer becomes your activity status, and push to talk keeps working in games.
 * Renders nothing, and does nothing in a plain browser.
 */
export function DesktopBridge() {
  const state = useState();
  const client = useClient();
  const voice = useVoice();

  // ---- game activity ----
  let published: string | undefined;
  const token = () => state.auth.getSession()?.token;
  const me = () => client().user?.id;

  function apply(game: string | null) {
    if (game && share()) {
      published = game;
      setMyActivity(token(), { kind: "playing", text: game });
    } else if (published) {
      // only clear what we set: a screen share or 3D room may own the status now
      if (activityFor(me() ?? "", me())?.text === published) setMyActivity(token(), null);
      published = undefined;
    }
  }

  onMount(() => {
    const games = window.gangioGames;
    if (!games) return;
    let latest: string | null = null;
    let detail: string | null = null;
    const publish = () => apply(latest === "Roblox" && detail && shareRoblox() ? `Roblox: ${detail}` : latest);
    const stop = games.onChange((game) => {
      latest = game;
      publish();
    });
    const stopDetail = games.onDetail?.((next) => {
      detail = next;
      publish();
    });
    createEffect(() => {
      games.enableDetail?.(share() && shareRoblox());
    });
    createEffect(() => {
      const on = share();
      games.enable(on);
      if (!on) apply(null);
      else publish();
    });
    games.ask();
    onCleanup(() => {
      stop();
      stopDetail?.();
      apply(null);
    });
  });

  // ---- mic chain and push to talk settings (also apply in a plain browser) ----
  createEffect(() => {
    setPttReleaseDelay(state.voice.pttReleaseDelay);
  });
  createEffect(() => {
    // read everything that decides what the mic chain is, so a change re-applies it
    void [
      state.voice.noiseSupression,
      state.voice.echoCancellation,
      state.voice.autoGainControl,
      state.voice.inputVolume,
      state.voice.gateEnabled,
      state.voice.levelerEnabled,
    ];
    voice.applyMicProcessing();
  });

  // ---- global mute / deafen shortcuts (work while a game has focus) ----
  onMount(() => {
    const hk = window.gangioHotkeys;
    if (!hk) return;
    const stop = hk.onTrigger((id) => {
      if (id === "toggle_mute") void voice.toggleMute();
      else if (id === "toggle_deafen") void voice.toggleDeafen();
    });
    createEffect(() => {
      // only while in a call, so we don't hold the keys when they can't do anything
      const bindings: Record<string, string> = {};
      if (voice.state() === "CONNECTED") {
        for (const id of ["toggle_mute", "toggle_deafen"] as const) {
          const combo = keybind(id);
          if (combo) bindings[id] = combo;
        }
      }
      void hk.set(bindings).then(setGlobalBound).catch(() => setGlobalBound([]));
    });
    onCleanup(() => {
      stop();
      setGlobalBound([]);
      void hk.set({});
    });
  });

  // ---- global push to talk ----
  onMount(() => {
    const ptt = window.gangioPtt;
    if (!ptt?.supported) return;
    const stop = ptt.onChange((held) => (held ? pttPress(voice) : pttRelease(voice)));
    createEffect(() => {
      const key = keybind("push_to_talk").split("+").pop();
      // listen only while it can matter: bound, and in a call
      // (only the key is sent, and a plain click must never open the mic)
      ptt.set(key && !isClick(key) && voice.state() === "CONNECTED" ? key : null);
    });
    onCleanup(() => {
      stop();
      ptt.set(null);
    });
  });

  return null;
}
