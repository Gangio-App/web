import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * Modal to create or join a server: two big choices
 */
export function CreateOrJoinServerModal(
  props: DialogProps & Modals & { type: "create_or_join_server" },
) {
  const { openModal } = useModals();
  const { t } = useLingui();

  function pick(type: "create_server" | "join_server") {
    props.onClose();
    openModal({ type, client: props.client });
  }

  return (
    <Dialog show={props.show} onClose={props.onClose} title={t`Add a server`}>
      <Lead>
        <Trans>Start your own place, or join one with an invite.</Trans>
      </Lead>
      <Choices>
        <button type="button" onClick={() => pick("create_server")}>
          <span class="icon">
            <Symbol size={26}>add_home</Symbol>
          </span>
          <span class="title">
            <Trans>Create a server</Trans>
          </span>
          <span class="text">
            <Trans>For your friends, team or community.</Trans>
          </span>
        </button>
        <button type="button" onClick={() => pick("join_server")}>
          <span class="icon">
            <Symbol size={26}>link</Symbol>
          </span>
          <span class="title">
            <Trans>Join a server</Trans>
          </span>
          <span class="text">
            <Trans>Paste an invite link or code.</Trans>
          </span>
        </button>
      </Choices>
    </Dialog>
  );
}

const Lead = styled("p", {
  base: {
    margin: "0 0 14px",
    fontSize: "14px",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

const Choices = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
    minWidth: "min(420px, 80vw)",
    "& button": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      padding: "22px 14px 18px",
      border: "1px solid var(--gangio-divider)",
      borderRadius: "14px",
      cursor: "pointer",
      textAlign: "center",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition:
        "background var(--transitions-fast), transform var(--transitions-fast), border-color var(--transitions-fast)",
      "&:hover": {
        transform: "translateY(-2px)",
        borderColor: "var(--md-sys-color-primary)",
        background: "var(--md-sys-color-surface-container-highest)",
      },
    },
    "& .icon": {
      display: "grid",
      placeItems: "center",
      width: "52px",
      height: "52px",
      marginBottom: "4px",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
    "& .title": { fontSize: "15px", fontWeight: 700 },
    "& .text": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});
