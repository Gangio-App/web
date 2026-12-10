import { Show, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Avatar } from "@revolt/ui";

const GEM = "/assets/web/boosted.webp";

/**
 * Popup after boosting: you got (or kept) the booster badge
 */
export function BoosterCelebration(props: {
  serverName: string;
  firstTime: boolean;
  levelUp?: number;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const me = () => client().user;

  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") {
        e.stopPropagation();
        props.onClose();
      }
    };
    document.addEventListener("keydown", key, true);
    onCleanup(() => document.removeEventListener("keydown", key, true));
  });

  const thanks = () => {
    const server = props.serverName;
    return t`Thanks for boosting ${server}!`;
  };
  const levelText = () => {
    const level = props.levelUp;
    return t`You pushed the server to Level ${level}.`;
  };

  return (
    <Portal mount={document.getElementById("floating") ?? document.body}>
      <Scrim onClick={(e) => e.target === e.currentTarget && props.onClose()}>
        <Card role="dialog" aria-modal="true">
          <div class="gem">
            <img src={GEM} alt="" draggable={false} />
          </div>
          <h2>
            <Show when={props.firstTime} fallback={<Trans>You're still a booster</Trans>}>
              <Trans>You earned the Booster badge!</Trans>
            </Show>
          </h2>
          <p>{thanks()}</p>
          <Show when={props.levelUp}>
            <p class="level">{levelText()}</p>
          </Show>

          <div class="preview">
            <Avatar src={me()?.animatedAvatarURL} fallback={me()?.username} size={36} />
            <div>
              <span class="name">
                {me()?.displayName ?? me()?.username}
                <img src={GEM} alt="" width={16} height={16} draggable={false} />
              </span>
              <small>
                <Trans>Your gem shows next to your name in chat and the member list.</Trans>
              </small>
            </div>
          </div>

          <button type="button" onClick={props.onClose}>
            <Trans>Awesome</Trans>
          </button>
        </Card>
      </Scrim>
    </Portal>
  );
}

const Scrim = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 10002,
    display: "grid",
    placeItems: "center",
    padding: "20px",
    background: "rgba(0, 0, 0, 0.6)",
    animation: "gangioFadeUp 0.18s ease-out both",
  },
});

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    width: "min(400px, 100%)",
    padding: "28px 24px 20px",
    borderRadius: "18px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 24px 64px rgba(0, 0, 0, 0.5), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    animation: "gangioPopIn 0.38s cubic-bezier(.22,1,.36,1) both",
    "& .gem": {
      display: "grid",
      placeItems: "center",
      width: "96px",
      height: "96px",
      marginBottom: "14px",
      borderRadius: "50%",
      background: "color-mix(in srgb, #f47fff 14%, transparent)",
    },
    "& .gem img": { width: "60px", height: "60px", animation: "gangioPopIn 0.6s 0.12s cubic-bezier(.34,1.56,.64,1) both" },
    "& h2": { margin: "0 0 6px", fontSize: "20px", fontWeight: 800 },
    "& p": { margin: 0, fontSize: "14px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& p.level": { marginTop: "4px", fontWeight: 700, color: "#f47fff" },
    "& .preview": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      width: "100%",
      margin: "18px 0",
      padding: "12px 14px",
      borderRadius: "12px",
      textAlign: "left",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .preview > div": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .preview .name": { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "15px", fontWeight: 700 },
    "& .preview small": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      width: "100%",
      height: "42px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      color: "#fff",
      background: "#10b981",
      _hover: { filter: "brightness(1.08)" },
    },
  },
});
