import { useLingui } from "@lingui-solid/solid/macro";
import { BiSolidCheckCircle } from "solid-icons/bi";
import { styled } from "styled-system/jsx";

import { Tooltip } from "@revolt/ui";

/**
 * "OFFICIAL" / "RESMİ HESAP" tag shown next to the official Gangio account
 */
export function OfficialTag() {
  const { t } = useLingui();
  return (
    <Tooltip content={t`Official Gangio account`} placement="top">
      <Tag>
        <BiSolidCheckCircle size={12} />
        {t`Official account`}
      </Tag>
    </Tooltip>
  );
}

const Tag = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "3px",
    flexShrink: 0,
    padding: "1px 6px",
    borderRadius: "999px",
    background: "var(--md-sys-color-primary)",
    color: "var(--md-sys-color-on-primary)",
    fontSize: "10px",
    fontWeight: 700,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    lineHeight: "16px",
    whiteSpace: "nowrap",
  },
});
