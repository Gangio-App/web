import { Show, createSignal } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useNavigate } from "@revolt/routing";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { DOWNLOAD_URLS } from "./downloadUrls";

const HIDE_KEY = "gangio:hide-download-bar";

/** Desktop browsers only: the app isn't a thing on phones */
const isDesktopBrowser = () =>
  !window.native && !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

/**
 * Closable bar at the top for people using Gangio in a browser
 */
export function DownloadBar() {
  const { t } = useLingui();
  const navigate = useNavigate();
  const [hidden, setHidden] = createSignal(
    !isDesktopBrowser() || localStorage.getItem(HIDE_KEY) === "1",
  );

  const isWindows = /Windows/i.test(navigator.userAgent);
  const isMac = /Macintosh|Mac OS X/i.test(navigator.userAgent);

  function close() {
    localStorage.setItem(HIDE_KEY, "1");
    setHidden(true);
  }

  function download() {
    if (isWindows) window.open(DOWNLOAD_URLS.windows, "_blank", "noopener");
    else navigate("/download");
  }

  return (
    <Show when={!hidden()}>
      <Bar role="region" aria-label={t`Get the desktop app`}>
        <span class="os" aria-hidden="true">
          <Show when={isWindows} fallback={<Show when={isMac} fallback={<Symbol size={20}>computer</Symbol>}><AppleLogo /></Show>}>
            <WindowsLogo />
          </Show>
        </span>
        <span class="text">
          <strong>{t`Gangio is better on desktop.`}</strong>{" "}
          <span class="sub">{t`Quicker to open and always one click away.`}</span>
        </span>
        <button class="get" onClick={download}>
          <Symbol size={16}>download</Symbol>
          {isWindows ? t`Download for Windows` : isMac ? t`Download for Mac` : t`Download the app`}
        </button>
        <button class="close" aria-label={t`Close`} onClick={close}>
          <Symbol size={18}>close</Symbol>
        </button>
      </Bar>
    </Show>
  );
}

function WindowsLogo() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
      <path d="M3 5.1 10.4 4v7.2H3V5.1Zm8.3-1.2L21 2.5v8.7h-9.7V3.9ZM3 12.8h7.4V20L3 18.9v-6.1Zm8.3 0H21v8.7l-9.7-1.4v-7.3Z" />
    </svg>
  );
}

function AppleLogo() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
      <path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-1-2.5-3.9ZM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4Z" />
    </svg>
  );
}

const Bar = styled("div", {
  base: {
    position: "relative",
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    minHeight: "38px",
    padding: "4px 48px 4px 16px",
    fontSize: "13px",
    color: "#ecfdf5",
    background: "linear-gradient(90deg, #064e3b, #047857 50%, #064e3b)",
    animation: "gangioFadeUp 0.3s ease-out both",
    "& .os": { display: "grid", placeItems: "center", flexShrink: 0, opacity: 0.95 },
    "& .text": { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& strong": { fontWeight: 700 },
    "& .sub": { opacity: 0.8, "@media (max-width: 900px)": { display: "none" } },
    "& .get": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      flexShrink: 0,
      height: "28px",
      padding: "0 12px",
      border: "none",
      borderRadius: "999px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12px",
      fontWeight: 800,
      color: "#064e3b",
      background: "#fff",
      transition: "transform 0.15s",
      _hover: { transform: "translateY(-1px)" },
    },
    "& .close": {
      position: "absolute",
      right: "10px",
      top: "50%",
      transform: "translateY(-50%)",
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "inherit",
      background: "transparent",
      _hover: { background: "rgba(255, 255, 255, 0.12)" },
    },
  },
});
