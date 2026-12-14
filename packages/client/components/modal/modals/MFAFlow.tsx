import { createFormControl, createFormGroup } from "solid-forms";
import { BiRegularArchive, BiSolidKey, BiSolidKeyboard } from "solid-icons/bi";
import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { API } from "stoat.js";
import { styled } from "styled-system/jsx";

import {
  CircularProgress,
  Dialog,
  DialogProps,
  Form2,
} from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Field } from "./MFAField";
import { Modals } from "../types";

/**
 * Modal to create an MFA ticket
 */
export function MFAFlowModal(
  props: DialogProps & Modals & { type: "mfa_flow" },
) {
  const { t } = useLingui();
  const { showError } = useModals();

  // Keep track of available methods
  const [methods, setMethods] = createSignal<API.MFAMethod[] | undefined>(
    // eslint-disable-next-line solid/reactivity
    props.state === "unknown" ? props.available_methods : undefined,
  );

  // Current state of the modal
  const [selectedMethod, setSelected] = createSignal<API.MFAMethod>();

  const group = createFormGroup({
    password: createFormControl(""),
    totp_code: createFormControl(""),
    recovery_code: createFormControl(""),
  });

  // Fetch available methods if they have not been provided.
  onMount(() => {
    if (!methods() && props.state === "known") {
      setMethods(props.mfa.availableMethods);
    }
  });

  // Always select first available method if only one available.
  createEffect(() => {
    const list = methods();
    if (list) {
      setSelected(list.find((entry) => entry !== "Recovery"));
    }
  });

  /**
   * Callback to generate a new ticket or send response back up the chain
   */
  async function onSubmit() {
    try {
      const method = selectedMethod();
      if (!method) return;

      let mfa_response: API.MFAResponse;

      switch (method) {
        case "Password":
          mfa_response = { password: group.controls.password.value };
          break;
        case "Totp":
          mfa_response = { totp_code: group.controls.totp_code.value };
          break;
        case "Recovery":
          mfa_response = { recovery_code: group.controls.recovery_code.value };
          break;
        default:
          return;
      }

      if (props.state === "known") {
        const ticket = await props.mfa.createTicket(mfa_response);
        props.callback(ticket);
      } else {
        props.callback(mfa_response);
      }

      props.onClose();
    } catch (error) {
      showError(error);
    }
  }

  function onCancel() {
    props.callback();
    props.onClose();
  }

  function onBack() {
    if ((methods()?.length ?? 0) <= 1) {
      onCancel();
    } else {
      setSelected(undefined);

      // Clear form values
      group.controls.password.setValue("");
      group.controls.totp_code.setValue("");
      group.controls.recovery_code.setValue("");
    }
  }

  function canSubmit() {
    return (
      Form2.canSubmit(group) &&
      (group.controls.password.value ||
        group.controls.totp_code.value ||
        group.controls.recovery_code.value)
    );
  }

  const getActions = () => {
    if (selectedMethod()) {
      return [
        {
          text: <Trans>Cancel</Trans>,
          onClick: () => {
            onCancel();
            return false;
          },
        },
        {
          text: <Trans>Confirm</Trans>,
          onClick: () => {
            onSubmit();
            return false;
          },
          isDisabled: !canSubmit(),
        },
      ];
    }

    return [
      {
        text: <Trans>Cancel</Trans>,
        onClick: () => {
          onCancel();
          return false;
        },
      },
    ];
  };

  const submit = Form2.useSubmitHandler(group, onSubmit);

  const methodName = (method: API.MFAMethod) => {
    switch (method) {
      case "Password":
        return <Trans>Password</Trans>;
      case "Totp":
        return <Trans>Authenticator app</Trans>;
      case "Recovery":
        return <Trans>Recovery code</Trans>;
    }
  };

  const methodHint = (method: API.MFAMethod) => {
    switch (method) {
      case "Password":
        return <Trans>Type the password you use to log in.</Trans>;
      case "Totp":
        return <Trans>Use the 6-digit code from your authenticator app.</Trans>;
      case "Recovery":
        return <Trans>Use one of the codes you saved when you set up 2FA.</Trans>;
    }
  };

  const methodIcon = (method: API.MFAMethod) => {
    switch (method) {
      case "Password":
        return <BiSolidKeyboard size={20} />;
      case "Totp":
        return <BiSolidKey size={20} />;
      case "Recovery":
        return <BiRegularArchive size={20} />;
    }
  };

  return (
    <Dialog
      show={props.show}
      onClose={() =>
        props.state === "unknown" || selectedMethod()
          ? undefined
          : props.onClose()
      }
      title={
        props.state === "unknown" ? (
          <Trans>Two-step verification</Trans>
        ) : (
          <Trans>Confirm it's you</Trans>
        )
      }
      actions={getActions()}
      isDisabled={group.isPending}
    >
      <form onSubmit={submit}>
        <Flow>
          <Switch
            fallback={
              <>
                <p class="lead">
                  <Trans>Choose how you want to confirm this action.</Trans>
                </p>
                <Card>
                  <Show when={methods()} fallback={<Loading />}>
                    <For each={methods()}>
                      {(method) => (
                        <Method
                          type="button"
                          onClick={() => {
                            setSelected(method);
                            group.controls.password.setValue("");
                            group.controls.totp_code.setValue("");
                            group.controls.recovery_code.setValue("");
                          }}
                        >
                          <span class="icon">{methodIcon(method)}</span>
                          <span class="text">
                            <strong>{methodName(method)}</strong>
                            <span>{methodHint(method)}</span>
                          </span>
                          <Symbol size={20}>chevron_right</Symbol>
                        </Method>
                      )}
                    </For>
                  </Show>
                </Card>
              </>
            }
          >
            <Match when={selectedMethod()}>
              {(method) => (
                <Card>
                  <div class="head">
                    <span class="icon">{methodIcon(method())}</span>
                    <div class="text">
                      <strong>{methodName(method())}</strong>
                      <span>{methodHint(method())}</span>
                    </div>
                  </div>
                  <Switch>
                    <Match when={method() === "Password"}>
                      <Field
                        control={group.controls.password}
                        type="password"
                        label={t`Password`}
                        autocomplete="current-password"
                      />
                    </Match>
                    <Match when={method() === "Totp"}>
                      <Field
                        control={group.controls.totp_code}
                        type="text"
                        label={t`6-digit code`}
                        autocomplete="one-time-code"
                        code
                        onComplete={() => onSubmit()}
                      />
                    </Match>
                    <Match when={method() === "Recovery"}>
                      <Field
                        control={group.controls.recovery_code}
                        type="text"
                        label={t`Recovery code`}
                        autocomplete="off"
                      />
                    </Match>
                  </Switch>
                  <Show when={(methods()?.length ?? 0) > 1}>
                    <button type="button" class="back" onClick={onBack}>
                      <Symbol size={18}>arrow_back</Symbol>
                      <Trans>Use another method</Trans>
                    </button>
                  </Show>
                </Card>
              )}
            </Match>
          </Switch>
        </Flow>
      </form>
    </Dialog>
  );
}

function Loading() {
  return (
    <div class="loading">
      <CircularProgress />
    </div>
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
    "& .loading": { display: "grid", placeItems: "center", padding: "24px" },
  },
});

const Card = styled("div", {
  base: {
    animation: "gangioMfaFade 180ms ease-out",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .head": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "14px 16px",
      borderBottom:
        "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    },
    "& .icon": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "38px",
      height: "38px",
      borderRadius: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .text": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .text strong": { fontSize: "14px", fontWeight: 700 },
    "& .text span": {
      fontSize: "12.5px",
      lineHeight: 1.45,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .head + *": { margin: "14px 16px" },
    "& .head + * input": { minWidth: 0 },
    "& .back": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      alignSelf: "flex-start",
      margin: "0 16px 14px",
      padding: 0,
      border: "none",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-primary)",
      background: "transparent",
    },
  },
});

const Method = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    padding: "14px 16px",
    border: "none",
    cursor: "pointer",
    textAlign: "left",
    font: "inherit",
    color: "var(--md-sys-color-on-surface)",
    background: "transparent",
    transition: "background 0.12s",
    _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)" },
    "& + &": {
      borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    },
    "& > :last-child": { color: "var(--md-sys-color-on-surface-variant)" },
  },
});
