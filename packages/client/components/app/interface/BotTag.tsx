import { Show } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { BiSolidCheckCircle } from "solid-icons/bi";
import { styled } from "styled-system/jsx";
import { floating as attachFloating } from "@revolt/ui/directives";

/** Gennie's id (kept here too: files @revolt/ui imports can't pull in the client lib) */
const GENNIE_ID = "01M9WWT7CGJCYDVE3KT4ZEVSHK";

/**
 * "BOT" pill shown next to bot accounts. Gennie, Gangio's own app, gets
 * "APP" with a check instead.
 */
export function BotTag(props: { verified?: boolean; userId?: string }) {
  const { t } = useLingui();
  const app = () => props.userId === GENNIE_ID;
  return (
    <Tag
      data-app={app() ? "" : undefined}
      ref={(el: HTMLElement) => attachFloating(el, () => ({
        tooltip: { placement: "top", content: app() ? t`Gennie is Gangio's built-in app` : t`This account is a bot` },
      }))}
    >
      <Show when={app()} fallback={<>{props.verified ? "✓ " : ""}BOT</>}>
        <BiSolidCheckCircle size={11} />
        {t`APP`}
      </Show>
    </Tag>
  );
}

const Tag = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "3px",
    flexShrink: 0,
    height: "16px",
    padding: "0 5px",
    borderRadius: "5px",
    fontSize: "10px",
    fontWeight: 800,
    letterSpacing: "0.05em",
    lineHeight: 1,
    color: "#fff",
    background: "#5865f2",
    whiteSpace: "nowrap",
    cursor: "default",
    "&[data-app]": { background: "var(--md-sys-color-primary)", color: "var(--md-sys-color-on-primary)" },
  },
});
