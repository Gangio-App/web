import { createFormControl, createFormGroup } from "solid-forms";
import { QRCodeSVG } from "solid-qr-code";
import { createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Dialog, DialogProps, Form2 } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";
import { Field } from "./MFAField";

/**
 * Modal to display QR code and secret key for MFA and accept the correct code
 */
export function MFAEnableTOTPModal(
  props: DialogProps & Modals & { type: "mfa_enable_totp" },
) {
  const { t } = useLingui();
  const { showError } = useModals();
  const [copied, setCopied] = createSignal(false);

  const group = createFormGroup({
    code: createFormControl("", { required: true }),
  });

  /**
   * Generate OTP URI
   */
  const uri = () => {
    const issuer = "gangio.pro";
    const label = `${issuer}:${props.identifier}`;
    return `otpauth://totp/${encodeURIComponent(label)}?secret=${encodeURIComponent(
      props.secret,
    )}&issuer=${encodeURIComponent(issuer)}`;
  };

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(props.secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard can be blocked; the code is still selectable
    }
  }

  async function onSubmit() {
    try {
      const code = group.controls.code.value.trim().replace(/\s/g, "");
      await props.callback(code);
      props.onClose();
    } catch (error) {
      showError(error);
    }
  }

  const submit = Form2.useSubmitHandler(group, onSubmit);

  return (
    <Dialog
      show={props.show}
      onClose={() => {
        props.callback();
        props.onClose();
      }}
      title={<Trans>Turn on two-factor authentication</Trans>}
      actions={[
        {
          text: <Trans>Cancel</Trans>,
          onClick() {
            props.callback();
          },
        },
        {
          text: <Trans>Turn on 2FA</Trans>,
          onClick() {
            onSubmit();
            return false;
          },
          isDisabled: !Form2.canSubmit(group),
        },
      ]}
      isDisabled={group.isPending}
    >
      <form onSubmit={submit}>
        <Flow>
          <p class="lead">
            <Trans>
              Add one more step at login. Even if someone gets your password,
              they can't get in.
            </Trans>
          </p>

          <Card>
            <div class="row">
              <Step>1</Step>
              <div class="text">
                <strong>
                  <Trans>Scan with your authenticator app</Trans>
                </strong>
                <span>
                  <Trans>
                    Google Authenticator, Authy, 1Password and others work.
                  </Trans>
                </span>
              </div>
            </div>
            <div class="qr">
              <Qr>
                <QRCodeSVG
                  value={uri()}
                  backgroundColor="white"
                  foregroundColor="black"
                  level="medium"
                  height={148}
                  width={148}
                  backgroundAlpha={1}
                  foregroundAlpha={1}
                />
              </Qr>
            </div>
            <div class="secret">
              <div class="text">
                <span class="label">
                  <Trans>Or type this key</Trans>
                </span>
                <code>{props.secret}</code>
              </div>
              <button
                type="button"
                class="copy"
                aria-label={t`Copy key`}
                onClick={copySecret}
              >
                <Symbol size={18}>{copied() ? "check" : "content_copy"}</Symbol>
                {copied() ? <Trans>Copied</Trans> : <Trans>Copy</Trans>}
              </button>
            </div>
          </Card>

          <Card>
            <div class="row">
              <Step>2</Step>
              <div class="text">
                <strong>
                  <Trans>Enter the code from the app</Trans>
                </strong>
                <span>
                  <Trans>The code changes every 30 seconds.</Trans>
                </span>
              </div>
            </div>
            <div class="field">
              <Field
                control={group.controls.code}
                type="text"
                label={t`6-digit code`}
                autocomplete="one-time-code"
                code
                onComplete={() => onSubmit()}
              />
            </div>
          </Card>

          <p class="note">
            <Symbol size={18}>shield</Symbol>
            <Trans>
              Right after this, save your recovery codes. They are the only way
              back in if you lose the app.
            </Trans>
          </p>
        </Flow>
      </form>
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
    display: "flex",
    flexDirection: "column",
    borderRadius: "18px",
    padding: "14px 16px",
    gap: "12px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .row": { display: "flex", alignItems: "flex-start", gap: "12px" },
    "& .text": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .text strong": { fontSize: "14px", fontWeight: 700 },
    "& .text > span": {
      fontSize: "12.5px",
      lineHeight: 1.45,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .qr": { display: "grid", placeItems: "center", padding: "4px 0" },
    "& .secret": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "10px 12px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .secret .text": { flex: 1 },
    "& .secret .label": {
      fontSize: "11px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& code": {
      fontFamily: "var(--fonts-monospace, monospace)",
      fontSize: "13px",
      letterSpacing: "0.06em",
      wordBreak: "break-all",
      userSelect: "all",
    },
    "& .copy": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      flexShrink: 0,
      height: "30px",
      padding: "0 10px",
      border: "none",
      borderRadius: "999px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      _hover: { filter: "brightness(1.08)" },
    },
  },
});

const Step = styled("span", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "24px",
    height: "24px",
    marginTop: "1px",
    borderRadius: "999px",
    fontSize: "12px",
    fontWeight: 800,
    color: "var(--md-sys-color-on-primary)",
    background: "var(--md-sys-color-primary)",
  },
});

const Qr = styled("div", {
  base: {
    borderRadius: "14px",
    padding: "8px",
    background: "#fff",
    display: "grid",
    placeItems: "center",
  },
});
