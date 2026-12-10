import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

/**
 * "BOT" pill shown next to bot accounts
 */
export function BotTag(props: { verified?: boolean }) {
  const { t } = useLingui();
  return (
    <Tag use:floating={{ tooltip: { placement: "top", content: t`This account is a bot` } }}>
      {props.verified ? "✓ " : ""}BOT
    </Tag>
  );
}

const Tag = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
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
  },
});
