import { For, createSignal } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * Modal to display a list of recovery codes
 */
export function MFARecoveryModal(
  props: DialogProps & Modals & { type: "mfa_recovery" },
) {
  const { mfaFlow, showError } = useModals();

  // Keep track of changes to recovery codes
  // eslint-disable-next-line solid/reactivity
  const [known, setCodes] = createSignal(props.codes);

  /**
   * Reset recovery codes
   */
  async function reset() {
    try {
      const ticket = await mfaFlow(props.mfa);
      if (ticket) {
        const codes = await ticket.generateRecoveryCodes();
        setCodes(codes);
      }
    } catch (error) {
      showError(error);
    }
  }

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Your recovery codes</Trans>}
      actions={[
        {
          text: <Trans>Get new codes</Trans>,
          onClick: () => {
            reset();
            return false;
          },
        },
        {
          text: <Trans>I saved them</Trans>,
          onClick: () => true,
        },
      ]}
    >
      <Flow>
        <p class="lead">
          <Trans>
            Keep these somewhere safe and offline. Each code works one time.
          </Trans>
        </p>
        <Card>
          <For each={known()}>
            {(code) => <code>{code}</code>}
          </For>
        </Card>
        <p class="note">
          <Symbol size={18}>info</Symbol>
          <Trans>
            No codes left? Get a new set. The old ones stop working right away.
          </Trans>
        </p>
      </Flow>
    </Dialog>
  );
}

const Flow = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    "& .lead": {
      margin: 0,
      fontSize: "13.5px",
      lineHeight: 1.5,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .note": {
      display: "flex",
      alignItems: "flex-start",
      gap: "8px",
      margin: 0,
      fontSize: "12.5px",
      lineHeight: 1.5,
      color: "var(--md-sys-color-on-surface-variant)",
      "& svg, & span": { flexShrink: 0 },
    },
  },
});

const Card = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "8px",
    padding: "14px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& code": {
      padding: "8px 10px",
      borderRadius: "10px",
      textAlign: "center",
      fontSize: "13.5px",
      letterSpacing: "0.05em",
      fontFamily: "var(--fonts-monospace, monospace)",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      userSelect: "all",
    },
  },
});
