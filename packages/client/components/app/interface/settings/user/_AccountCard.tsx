import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { frameFor } from "@revolt/common/lib/gangio";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { GenesisIcon } from "@revolt/app/interface/GenesisIcon";

import { useSettingsNavigation } from "../Settings";

/**
 * Who you are, with a shortcut to editing your profile
 */
export function AccountCard() {
  const client = useClient();
  const { page, navigate } = useSettingsNavigation();
  const me = () => client().user!;

  return (
    <Card data-on={page() === "profile" ? "" : undefined} onClick={() => navigate("profile")}>
      <Avatar size={44} src={me().animatedAvatarURL} frame={frameFor(me().id) ?? undefined} />
      <div>
        <strong>
          <b>{me().displayName}</b>
          <GenesisIcon userId={me().id} size={16} />
        </strong>
        <span>
          <Trans>Edit profile</Trans>
          <Symbol size={14}>edit</Symbol>
        </span>
      </div>
    </Card>
  );
}

const Card = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    padding: "10px",
    border: "none",
    borderRadius: "16px",
    cursor: "pointer",
    font: "inherit",
    textAlign: "left",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    transition: "background 0.15s",
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    "&[data-on]": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& > div": { minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& strong": { display: "flex", alignItems: "center", gap: "6px", minWidth: 0, fontSize: "15px", fontWeight: 800 },
    "& strong b": { fontWeight: "inherit", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& strong img": { flexShrink: 0 },
    "& span": { display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12.5px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
  },
});
