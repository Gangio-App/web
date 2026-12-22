import { createEffect, onMount } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";

import { useClientLifecycle } from "@revolt/client";
import { useLocation } from "@revolt/routing";

/** Pages that don't need an account's data: shown as soon as they can be drawn */
const PUBLIC_PAGE =
  /^\/(login|privacy|terms|paid-services|cookies|acceptable-use|guidelines|safety|contact|downloads?)(\/|$)/;

/** The most the loading screen waits for the finishing touches (fonts, pictures) */
const POLISH = 2500;
/** With no answer from the server by now, show the app and its own connection notice */
const GIVE_UP = 12_000;

const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Fonts, the opened page and the pictures on screen, so nothing pops in afterwards */
async function settled() {
  await document.fonts?.ready;
  const page = () => document.querySelector("[data-app-page]");
  while (page() && !page()!.childElementCount) await wait(50);
  await wait(50);
  const shown = [...document.images].filter((img) => {
    if (img.complete) return false;
    const box = img.getBoundingClientRect();
    return box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
  });
  await Promise.all(
    shown.map(
      (img) =>
        new Promise<void>((done) => {
          img.addEventListener("load", () => done(), { once: true });
          img.addEventListener("error", () => done(), { once: true });
        }),
    ),
  );
}

let leaving = false;

/** Fade out the loading screen written in index.html */
async function leave(polish: boolean, language?: () => string) {
  if (leaving) return;
  leaving = true;
  if (polish) await Promise.race([settled(), wait(POLISH)]);
  const boot = document.getElementById("boot");
  if (!boot) return;

  // the next start opens in this theme's colours and this language
  try {
    const css = getComputedStyle(document.body);
    const colour = (name: string) => css.getPropertyValue(`--md-sys-color-${name}`).trim();
    if (colour("surface-container-high"))
      localStorage.setItem("gangio.boot", JSON.stringify([colour("surface-container-high"), colour("on-surface"), language?.()]));
  } catch {
    // private mode: the defaults are fine
  }

  boot.classList.add("leaving");
  setTimeout(() => boot.remove(), 300);

  // fetch the pages people open next while nothing else is going on
  if (polish) (window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 1500)))(warmUp);
}

function warmUp() {
  // someone saving data gets each page when they open it
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  for (const page of [
    () => import("./interface/channels/ChannelPage"),
    () => import("./interface/ServerHome"),
    () => import("./interface/Friends"),
  ])
    void page().catch(() => {});
}

/** Keeps the loading screen up until there is something worth showing */
export function BootScreen() {
  const { isLoggedIn, lifecycle } = useClientLifecycle();
  const location = useLocation();
  const { i18n } = useLingui();

  onMount(() => {
    const boot = document.getElementById("boot");
    if (!boot) return;
    boot.dataset.started = "";
    // the desktop app's window buttons stay within reach
    if (window.native && window.desktopConfig?.get().customFrame) boot.style.top = "29px";
    setTimeout(() => void leave(false), GIVE_UP);
  });

  createEffect(() => {
    if (PUBLIC_PAGE.test(location.pathname) || !isLoggedIn()) void leave(false);
    else if (lifecycle.loadedOnce()) void leave(true, () => i18n().locale);
  });

  return null;
}
