import { For, JSX, Show, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { CONFIGURATION } from "@revolt/common";
import { useError } from "@revolt/i18n";
import { Checkbox2, Column } from "@revolt/ui";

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
          <>
            {field.field === "log-out" ? (
              <Checkbox2 name={field.field}>
                {fieldConfiguration[field.field].name()}
              </Checkbox2>
            ) : (
              <AuthField
                field={field.field}
                config={fieldConfiguration[field.field] as FieldConfig}
                disabled={field.disabled}
                value={field.value}
              />
            )}
          </>
        );
      }}
    </For>
  );
}

type FieldConfig = {
  type?: "email" | "password" | "text";
  minLength?: number;
  autocomplete?: string;
  name: () => string;
  placeholder: () => string;
};

const FIELD_ICON: Record<string, string> = {
  email: "mail",
  password: "lock",
  "new-password": "lock",
  username: "alternate_email",
  invite: "confirmation_number",
};

/**
 * One auth input: label above, icon inside, a soft ring while focused and a
 * show/hide eye on passwords
 */
function AuthField(props: { field: string; config: FieldConfig; disabled?: boolean; value?: string }) {
  const { t } = useLingui();
  const [shown, setShown] = createSignal(false);
  const [touched, setTouched] = createSignal(false);
  const password = () => props.config.type === "password";
  return (
    <FieldBox data-touched={touched() ? "" : undefined}>
      <span class="label">{props.config.name()}</span>
      <span class="box">
        <span class="ic">
          <Symbol size={20}>{FIELD_ICON[props.field] ?? "edit"}</Symbol>
        </span>
        <input
          required
          name={props.field}
          type={password() && shown() ? "text" : props.config.type}
          minLength={props.config.minLength}
          autocomplete={props.config.autocomplete}
          placeholder={props.config.placeholder()}
          disabled={props.disabled}
          value={props.value ?? ""}
          onBlur={() => setTouched(true)}
        />
        <Show when={password()}>
          <button
            type="button"
            class="eye"
            aria-label={shown() ? t`Hide password` : t`Show password`}
            onClick={() => setShown(!shown())}
          >
            <Symbol size={20}>{shown() ? "visibility_off" : "visibility"}</Symbol>
          </button>
        </Show>
      </span>
    </FieldBox>
  );
}

const FieldBox = styled("label", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "7px",
    "& .label": {
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
      transition: "color 0.15s",
    },
    "&:focus-within .label": { color: "var(--md-sys-color-primary)" },
    "& .box": {
      display: "flex",
      alignItems: "center",
      height: "48px",
      borderRadius: "13px",
      background: "color-mix(in srgb, var(--md-sys-color-surface-container-highest) 70%, transparent)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
      transition: "box-shadow 0.18s cubic-bezier(.23,1,.32,1), background 0.18s",
    },
    "& .box:hover": {
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 20%, transparent)",
    },
    "& .box:focus-within": {
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow:
        "inset 0 0 0 1.5px var(--md-sys-color-primary), 0 0 0 4px color-mix(in srgb, var(--md-sys-color-primary) 20%, transparent)",
    },
    "&[data-touched] .box:has(input:invalid:not(:placeholder-shown))": {
      boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-error)",
    },
    "& .ic": {
      display: "grid",
      placeItems: "center",
      width: "44px",
      flexShrink: 0,
      color: "var(--md-sys-color-outline)",
      transition: "color 0.15s, transform 0.25s cubic-bezier(.34,1.56,.64,1)",
    },
    "& .box:focus-within .ic": { color: "var(--md-sys-color-primary)", transform: "scale(1.08)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "100%",
      padding: "0 14px 0 0",
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "15px",
      color: "var(--md-sys-color-on-surface)",
      userSelect: "text",
    },
    "& input::placeholder": { color: "var(--md-sys-color-outline)", opacity: 0.8 },
    "& input:disabled": { opacity: 0.5, cursor: "not-allowed" },
    // keep browser autofill from painting the field yellow
    "& input:-webkit-autofill": {
      WebkitTextFillColor: "var(--md-sys-color-on-surface)",
      transition: "background-color 9999s",
    },
    "& .eye": {
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      marginRight: "6px",
      border: "none",
      borderRadius: "9px",
      cursor: "pointer",
      color: "var(--md-sys-color-outline)",
      background: "transparent",
      transition: "background 0.15s, color 0.15s",
      _hover: {
        color: "var(--md-sys-color-on-surface)",
        background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      },
    },
  },
});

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
              <img class="art" src="/assets/web/areyourobot.webp" alt="" width={240} height={160} />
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
    "& .art": { display: "block", width: "240px", height: "160px", objectFit: "contain", margin: "-8px 0 6px", userSelect: "none", pointerEvents: "none" },
    "& h2": { margin: 0, fontSize: "22px", fontWeight: 800 },
    "& p": { margin: "0 0 14px", fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .widget": { minHeight: "70px", display: "grid", placeItems: "center", gap: "8px" },
  },
});
