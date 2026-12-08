import { Show } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { tagFor } from "@revolt/common/lib/gangio";
import { Tooltip } from "@revolt/ui";

/**
 * Server tag a user wears next to their name (unlocked by server boosts)
 */
export function ServerTag(props: { userId?: string }) {
  const { t } = useLingui();
  const tag = () => tagFor(props.userId);

  return (
    <Show when={tag()}>
      {(s) => {
        const serverName = s().name;
        return (
          <Tooltip content={t`Server tag of ${serverName}`} placement="top">
            <Tag>
              <Show when={s().icon} fallback={<span class="dot" />}>
                <img src={`/autumn/icons/${s().icon}`} alt="" draggable={false} />
              </Show>
              {s().tag}
            </Tag>
          </Tooltip>
        );
      }}
    </Show>
  );
}

const Tag = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    flexShrink: 0,
    height: "18px",
    padding: "0 6px 0 3px",
    borderRadius: "6px",
    fontSize: "10.5px",
    fontWeight: 800,
    letterSpacing: "0.05em",
    lineHeight: 1,
    whiteSpace: "nowrap",
    verticalAlign: "middle",
    color: "var(--md-sys-color-on-surface)",
    background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    userSelect: "none",
    "& img, & .dot": {
      width: "13px",
      height: "13px",
      borderRadius: "4px",
      objectFit: "cover",
    },
    "& .dot": { background: "var(--md-sys-color-primary)" },
  },
});
