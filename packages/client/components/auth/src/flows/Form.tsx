import { For, JSX, Show, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { CONFIGURATION } from "@revolt/common";
import { useError } from "@revolt/i18n";
import { Checkbox2, Column, TextField } from "@revolt/ui";

/**
 * Available field types
 */
type Field =
  | "email"
  | "password"
  | "new-password"
  | "log-out"
  | "username"
  | "invite";

/**
 * Properties to apply to fields
 */
const useFieldConfiguration = () => {
  const { t } = useLingui();

  return {
    email: {
      type: "email" as const,
      name: () => t`Email`,
      placeholder: () => t`Please enter your email.`,
      autocomplete: "email",
    },
    password: {
      minLength: 8,
      type: "password" as const,
      "toggle-password": true,
      name: () => t`Password`,
      placeholder: () => t`Enter your current password.`,
    },
    "new-password": {
      minLength: 8,
      type: "password" as const,
      "toggle-password": true,
      autocomplete: "new-password",
      name: () => t`New Password`,
      placeholder: () => t`Enter a new password.`,
    },
    "log-out": {
      name: () => t`Log out of all other sessions`,
    },
    username: {
      minLength: 2,
      type: "text" as const,
      autocomplete: "none",
      name: () => t`Username`,
      placeholder: () => t`Enter your preferred username.`,
    },
    invite: {
      minLength: 1,
      type: "text" as const,
      autocomplete: "none",
      name: () => t`Invite Code`,
      placeholder: () => t`Enter your invite code.`,
    },
  };
};

interface FieldProps {
  /**
   * Fields to gather
   */
  fields: (Field | FieldPreset)[];
}

interface FieldPreset {
  field: Field;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value?: any;
  disabled?: boolean;
}

/**
 * Render a bunch of fields with preset values
 */
export function Fields(props: FieldProps) {
  const fieldConfiguration = useFieldConfiguration();

  return (
    <For each={props.fields}>
      {(field) => {
        // If field is just a Field value, convert it to a FieldPreset
        if (typeof field === "string") {
          field = { field: field };
        }
        return (
          <label>
            {field.field === "log-out" ? (
              <Checkbox2 name={field.field}>
                {fieldConfiguration[field.field].name()}
              </Checkbox2>
            ) : (
              <TextField
                required
                {...fieldConfiguration[field.field]}
                name={field.field}
                label={fieldConfiguration[field.field].name()}
                placeholder={fieldConfiguration[field.field].placeholder()}
                disabled={field.disabled}
                value={field.value}
              />
            )}
          </label>
        );
      }}
    </For>
  );
}

interface Props {
  /**
   * Form children
   */
  children: JSX.Element;

  /**
   * Whether to include captcha token: a site key, or true to use the API's live config
   */
  captcha?: string | boolean;

  /**
   * Submission handler
   */
  onSubmit: (data: FormData) => Promise<void> | void;
}

/**
 * Small wrapper for HTML form
 */
export function Form(props: Props) {
  const [error, setError] = createSignal();
  const err = useError();
  const { t } = useLingui();

  /** Open "are you human?" check; resolves with the token, or undefined if closed */
  const [challenge, setChallenge] = createSignal<(token: string | undefined) => void>();
  const [sitekey, setSitekey] = createSignal<string>();
  const askCaptcha = () =>
    new Promise<string | undefined>((resolve) =>
      setChallenge(() => (token: string | undefined) => {
        setChallenge(undefined);
        resolve(token);
      }),
    );

  /**
   * Handle submission
   * @param event Form Event
   */
  async function onSubmit(event: Event) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget as HTMLFormElement);

    if (props.captcha) {
      const key = typeof props.captcha === "string" ? props.captcha : await captchaKeyFromApi();
      setSitekey(key);
    }

    if (sitekey()) {
      const token = await askCaptcha();
      if (!token) return;
      formData.set("captcha", token);
    }

    try {
      await props.onSubmit(formData);
    } catch (err) {
      setError(err);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <Column gap="lg">
        {props.children}
        <Show when={error()}>
          <div
            role="alert"
            style={{
              padding: "10px 12px",
              "border-radius": "12px",
              "font-size": "13px",
              "font-weight": 600,
              color: "var(--md-sys-color-error)",
              background: "color-mix(in srgb, var(--md-sys-color-error) 12%, transparent)",
            }}
          >
            {err(error())}
          </div>
        </Show>
      </Column>
      <Show when={sitekey() && challenge()}>
        <Portal mount={document.getElementById("floating") ?? document.body}>
          <CaptchaScrim onClick={(e) => e.target === e.currentTarget && challenge()?.(undefined)}>
            <CaptchaCard role="dialog" aria-modal="true">
              <button type="button" class="close" aria-label={t`Close`} onClick={() => challenge()?.(undefined)}>
                <Symbol size={22}>close</Symbol>
              </button>
              <div class="art">
                <Symbol size={44} fill>
                  smart_toy
                </Symbol>
                <span class="nope">
                  <Symbol size={20} fill>
                    help
                  </Symbol>
                </span>
              </div>
              <h2>
                <Trans>Wait! Are you human?</Trans>
              </h2>
              <p>
                <Trans>Please confirm you're not a robot.</Trans>
              </p>
              <div class="widget">
                <Turnstile sitekey={sitekey()!} onVerify={(token) => challenge()?.(token)} />
              </div>
            </CaptchaCard>
          </CaptchaScrim>
        </Portal>
      </Show>
    </form>
  );
}

let apiCaptcha: Promise<string | undefined> | undefined;

/** The captcha site key the API currently asks for (undefined when captcha is off) */
function captchaKeyFromApi() {
  apiCaptcha ??= fetch(`${CONFIGURATION.DEFAULT_API_URL}/`)
    .then((r) => r.json())
    .then((root) => (root?.features?.captcha?.enabled ? (root.features.captcha.key as string) : undefined))
    .catch(() => {
      apiCaptcha = undefined;
      return undefined;
    });
  return apiCaptcha;
}

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

let turnstileScript: Promise<TurnstileApi> | undefined;

/** Load Cloudflare Turnstile once */
function loadTurnstile() {
  const w = window as unknown as { turnstile?: TurnstileApi };
  if (w.turnstile) return Promise.resolve(w.turnstile);
  turnstileScript ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => (w.turnstile ? resolve(w.turnstile) : reject(new Error("Turnstile failed to load")));
    script.onerror = () => {
      turnstileScript = undefined;
      reject(new Error("Turnstile failed to load"));
    };
    document.head.appendChild(script);
  });
  return turnstileScript;
}

/**
 * Cloudflare Turnstile checkbox
 */
function Turnstile(props: { sitekey: string; onVerify: (token: string) => void }) {
  let el: HTMLDivElement | undefined;
  let id: string | undefined;
  const [failed, setFailed] = createSignal(false);

  onMount(() => {
    loadTurnstile()
      .then((turnstile) => {
        if (!el) return;
        id = turnstile.render(el, {
          sitekey: props.sitekey,
          theme: "dark",
          callback: (token: string) => props.onVerify(token),
          "error-callback": () => setFailed(true),
        });
      })
      .catch(() => setFailed(true));
  });

  onCleanup(() => {
    const w = window as unknown as { turnstile?: TurnstileApi };
    if (id) w.turnstile?.remove(id);
  });

  return (
    <>
      <div ref={el} />
      <Show when={failed()}>
        <small style={{ color: "var(--md-sys-color-error)" }}>
          <Trans>Couldn't load the check. Disable blockers for this site and try again.</Trans>
        </small>
      </Show>
    </>
  );
}

const CaptchaScrim = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 1000,
    display: "grid",
    placeItems: "center",
    padding: "16px",
    background: "rgba(0, 0, 0, 0.6)",
    animation: "scrimFadeIn 0.15s ease-out both",
    "--background": "rgba(0, 0, 0, 0.6)",
  },
});

const CaptchaCard = styled("div", {
  base: {
    position: "relative",
    width: "min(420px, 100%)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    padding: "32px 24px 28px",
    borderRadius: "18px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "0 24px 64px rgba(0, 0, 0, 0.5), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    animation: "gangioPopIn 0.3s cubic-bezier(0.34, 1.4, 0.64, 1) both",
    "& .close": {
      position: "absolute",
      top: "12px",
      right: "12px",
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .art": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "84px",
      height: "84px",
      marginBottom: "10px",
      borderRadius: "24px",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
      animation: "gangioBob 2.4s ease-in-out infinite",
    },
    "& .nope": {
      position: "absolute",
      right: "-8px",
      top: "-8px",
      display: "grid",
      placeItems: "center",
      width: "30px",
      height: "30px",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      boxShadow: "0 0 0 4px var(--md-sys-color-surface-container)",
    },
    "& h2": { margin: 0, fontSize: "22px", fontWeight: 800 },
    "& p": { margin: "0 0 14px", fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .widget": { minHeight: "70px", display: "grid", placeItems: "center", gap: "8px" },
  },
});
