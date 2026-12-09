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
        <img src="/assets/web/android-chrome-192x192.png" alt="" />
        <span class="text">
          <strong>{t`Gangio is better on desktop.`}</strong>{" "}
          <span class="sub">{t`Quicker to open and always one click away.`}</span>
        </span>
        <button class="get" onClick={download}>
          <Symbol size={16}>download</Symbol>
          {isWindows ? t`Download for Windows` : t`Download the app`}
        </button>
        <button class="close" aria-label={t`Close`} onClick={close}>
          <Symbol size={18}>close</Symbol>
        </button>
      </Bar>
    </Show>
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
    "& img": { width: "20px", height: "20px", borderRadius: "6px" },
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
