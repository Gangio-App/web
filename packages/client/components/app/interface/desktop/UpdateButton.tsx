import { Show, createEffect, createSignal, on, onCleanup } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import MdDownload from "@material-symbols/svg-400/outlined/download.svg?component-solid";

import { useVoice } from "@revolt/rtc";

import { appUpdate, applyUpdate, readyUpdate } from "../../../../src/updates";
import { symbolSize } from "../../../ui";

/** The update the card was already shown for, so it opens by itself only once */
let announced: string | undefined;

/**
 * Update icon on the right of the title bar: a ring while a new version is
 * downloading, green once it is ready. The first time, it opens a small card.
 */
export function UpdateButton() {
  const { t } = useLingui();
  const voice = useVoice();
  const [open, setOpen] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [right, setRight] = createSignal(8);
  let button: HTMLButtonElement | undefined;
  let card: HTMLDivElement | undefined;

  const downloading = () => !readyUpdate() && appUpdate().status === "downloading";
  const inCall = () => !!voice?.channel();

  const place = () => {
    if (button) setRight(Math.max(8, window.innerWidth - button.getBoundingClientRect().right));
  };
  const show = () => {
    place();
    setOpen(true);
  };

  createEffect(
    on(
      () => {
        const u = readyUpdate();
        return u && `${u.kind}:${u.version ?? ""}`;
      },
      (id) => {
        if (!id) return void setOpen(false);
        if (id === announced) return;
        announced = id;
        // after the icon has its place
        requestAnimationFrame(show);
      },
    ),
  );

  createEffect(() => {
    if (!open()) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("resize", place);
    window.addEventListener("keydown", key);
    onCleanup(() => {
      window.removeEventListener("resize", place);
      window.removeEventListener("keydown", key);
    });
  });

  return (
    <>
      <Show when={readyUpdate() || downloading()}>
        <IconButton
          ref={button}
          type="button"
          data-ready={readyUpdate() ? "" : undefined}
          disabled={downloading()}
          aria-expanded={open()}
          aria-label={downloading() ? t`Downloading an update` : t`Update ready`}
          title={downloading() ? t`Downloading an update` : t`Update ready`}
          style={{ "-webkit-app-region": "no-drag" }}
          onClick={() => (open() ? setOpen(false) : show())}
        >
          <MdDownload {...symbolSize(downloading() ? 14 : 20)} />
          <Show when={downloading()}>
            <span class="ring" />
          </Show>
        </IconButton>
      </Show>
      <Show when={open() && readyUpdate()}>
        {(update) => (
          <Portal>
            <Card
              ref={card}
              role="status"
              style={{ right: `${right()}px`, "-webkit-app-region": "no-drag" }}
            >
              <strong>
                <Show when={update().version} fallback={<Trans>A new version of Gangio is ready</Trans>}>
                  {(version) => <Trans>Gangio {version()} is ready</Trans>}
                </Show>
              </strong>
              <p>
                <Show when={inCall()} fallback={<Trans>It only takes a few seconds.</Trans>}>
                  <Trans>You'll leave the call you're in.</Trans>
                </Show>
              </p>
              <div class="actions">
                <button type="button" onClick={() => setOpen(false)}>
                  <Trans>Later</Trans>
                </button>
                <button
                  type="button"
                  class="go"
                  disabled={busy()}
                  onClick={() => {
                    setBusy(true);
                    applyUpdate();
                    // still here: it didn't restart, so let them try again
                    setTimeout(() => setBusy(false), 15e3);
                  }}
                >
                  <Show when={!busy()} fallback={<Trans>Updating…</Trans>}>
                    <Show when={update().kind === "app"} fallback={<Trans>Update</Trans>}>
                      <Trans>Restart now</Trans>
                    </Show>
                  </Show>
                </button>
              </div>
            </Card>
          </Portal>
        )}
      </Show>
    </>
  );
}

const IconButton = styled("button", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    height: "100%",
    aspectRatio: "1",
    padding: 0,
    border: "none",
    background: "none",
    color: "var(--md-sys-color-outline)",
    fill: "currentColor",
    cursor: "pointer",
    transition: "var(--transitions-fast) background-color",
    _hover: { background: "rgba(255, 255, 255, 0.05)" },
    _disabled: { cursor: "default", _hover: { background: "none" } },
    _focusVisible: { outline: "2px solid #10b981", outlineOffset: "-2px" },
    "&[data-ready]": { color: "#10b981" },
    "& .ring": {
      position: "absolute",
      inset: 0,
      margin: "auto",
      width: "21px",
      height: "21px",
      borderRadius: "50%",
      border: "2px solid color-mix(in srgb, var(--md-sys-color-on-surface) 14%, transparent)",
      borderTopColor: "#10b981",
      animation: "spin 1s linear infinite",
    },
  },
});

const Card = styled("div", {
  base: {
    position: "fixed",
    top: "36px",
    zIndex: 1000,
    // grows with the buttons: some languages need more room than English
    width: "max-content",
    minWidth: "min(290px, calc(100vw - 16px))",
    maxWidth: "min(380px, calc(100vw - 16px))",
    padding: "14px",
    borderRadius: "14px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 18px 44px -14px rgba(0, 0, 0, 0.7), inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
    animation: "gangioFadeUp 0.2s cubic-bezier(.22,1,.36,1)",
    "& strong": { display: "block", fontSize: "14.5px", fontWeight: 800, overflowWrap: "anywhere" },
    "& p": { margin: "3px 0 14px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .actions": { display: "flex", flexWrap: "wrap", justifyContent: "flex-end", gap: "8px" },
    "& button": {
      height: "34px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      whiteSpace: "nowrap",
      color: "var(--md-sys-color-on-surface)",
      background: "none",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    },
    "& .go": {
      color: "#fff",
      background: "#0b8a61",
      _hover: { background: "#0d9a6d" },
      _disabled: { opacity: 0.6, cursor: "default" },
    },
  },
});
