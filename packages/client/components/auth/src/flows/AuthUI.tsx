import { For, JSX, createMemo } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

/** Gangio is 13+ */
export const MIN_AGE = 13;

/** Kept until the first login, when it is saved to the account */
export const PENDING_DOB_KEY = "gangio:pending_dob";

/**
 * Age in whole years on a given day
 * @param dob YYYY-MM-DD
 */
export function ageOf(dob: string, now = new Date()) {
  const [y, m, d] = dob.split("-").map(Number);
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
  return age;
}

/**
 * Read the three date-of-birth selects from a form
 * @returns YYYY-MM-DD, or undefined when not complete
 */
export function dobFrom(data: FormData) {
  const y = Number(data.get("dob_year"));
  const m = Number(data.get("dob_month"));
  const d = Number(data.get("dob_day"));
  if (!y || !m || !d) return undefined;
  const date = new Date(y, m - 1, d);
  if (date.getMonth() !== m - 1) return undefined; // e.g. 31 February
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Month / Day / Year pickers, like Discord's sign-up
 */
export function DateOfBirth() {
  const { t, i18n } = useLingui();
  const months = createMemo(() => {
    const fmt = new Intl.DateTimeFormat(i18n().locale, { month: "long" });
    return Array.from({ length: 12 }, (_, i) => fmt.format(new Date(2000, i, 1)));
  });
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 110 }, (_, i) => thisYear - 3 - i);

  return (
    <DobBox>
      <span class="label">
        <Trans>Date of birth</Trans>
      </span>
      <div class="row">
        <select name="dob_month" required aria-label={t`Month`}>
          <option value="" disabled selected>
            {t`Month`}
          </option>
          <For each={months()}>{(name, i) => <option value={i() + 1}>{name}</option>}</For>
        </select>
        <select name="dob_day" required aria-label={t`Day`}>
          <option value="" disabled selected>
            {t`Day`}
          </option>
          <For each={Array.from({ length: 31 }, (_, i) => i + 1)}>
            {(d) => <option value={d}>{d}</option>}
          </For>
        </select>
        <select name="dob_year" required aria-label={t`Year`}>
          <option value="" disabled selected>
            {t`Year`}
          </option>
          <For each={years}>{(y) => <option value={y}>{y}</option>}</For>
        </select>
      </div>
      <span class="hint">
        <Trans>You need to be at least 13. This isn't shown on your profile.</Trans>
      </span>
    </DobBox>
  );
}

const DobBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    "& .label": { fontSize: "12px", fontWeight: 800, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--md-sys-color-on-surface-variant)" },
    "& .row": { display: "grid", gridTemplateColumns: "1.4fr 1fr 1.1fr", gap: "8px" },
    "& select": {
      appearance: "none",
      height: "44px",
      padding: "0 30px 0 12px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
      background:
        "var(--md-sys-color-surface-container-highest) url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='%23999'%3E%3Cpath d='M7 10l5 5 5-5z'/%3E%3C/svg%3E\") no-repeat right 10px center",
      outline: "none",
      boxShadow: "inset 0 0 0 1px transparent",
      transition: "box-shadow 0.15s",
      _focus: { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    },
    "& select:invalid": { color: "var(--md-sys-color-outline)" },
    "& option": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    "& .hint": { fontSize: "12px", color: "var(--md-sys-color-outline)" },
  },
});

/**
 * Required agreement to the terms
 */
export function TermsCheck() {
  const { t } = useLingui();
  // links are placed into the translated sentence by marker, so any word order works
  const TERMS = String.fromCharCode(1);
  const PRIVACY = String.fromCharCode(2);
  const parts = () =>
    t`I have read and agree to Gangio's ${TERMS} and ${PRIVACY}.`.split(new RegExp(`(${TERMS}|${PRIVACY})`));
  return (
    <Terms>
      <input type="checkbox" name="terms" required />
      <span>
        <For each={parts()}>
          {(part) =>
            part === TERMS ? (
              <a href="/terms" target="_blank">{t`Terms of Service`}</a>
            ) : part === PRIVACY ? (
              <a href="/privacy" target="_blank">{t`Privacy Policy`}</a>
            ) : (
              part
            )
          }
        </For>
      </span>
    </Terms>
  );
}

const Terms = styled("label", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "10px",
    fontSize: "13px",
    lineHeight: 1.45,
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    "& input": { flexShrink: 0, width: "18px", height: "18px", marginTop: "1px", accentColor: "var(--md-sys-color-primary)", cursor: "pointer" },
    "& a": { color: "var(--md-sys-color-primary)", fontWeight: 700 },
  },
});

/** Full-width main action */
export const Primary = styled("button", {
  base: {
    width: "100%",
    height: "46px",
    border: "none",
    borderRadius: "14px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "15px",
    fontWeight: 800,
    color: "var(--md-sys-color-on-primary)",
    background: "var(--md-sys-color-primary)",
    boxShadow: "0 10px 24px -12px var(--md-sys-color-primary)",
    transition: "filter 0.15s, transform 0.12s",
    _hover: { filter: "brightness(1.08)" },
    _active: { transform: "scale(0.98)" },
  },
});

/** Small line under the form: "Need an account? Register" */
export function AltLink(props: { children: JSX.Element }) {
  return <Alt>{props.children}</Alt>;
}

const Alt = styled("div", {
  base: {
    fontSize: "14px",
    color: "var(--md-sys-color-on-surface-variant)",
    "& a": { color: "var(--md-sys-color-primary)", fontWeight: 700, _hover: { textDecoration: "underline" } },
  },
});

/** "or" divider with the Steam button */
export function SteamLogin(props: { onClick: () => void }) {
  return (
    <>
      <Or>
        <i />
        <span>
          <Trans>or</Trans>
        </span>
        <i />
      </Or>
      <Steam type="button" onClick={props.onClick}>
        <img src="/assets/socials/steam.svg" alt="" />
        <Trans>Continue with Steam</Trans>
      </Steam>
    </>
  );
}

const Or = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    fontSize: "12px",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "var(--md-sys-color-outline)",
    "& i": { flex: 1, height: "1px", background: "var(--md-sys-color-outline-variant)", opacity: 0.6 },
  },
});

const Steam = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    width: "100%",
    height: "44px",
    border: "none",
    borderRadius: "14px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-highest)",
    transition: "background 0.15s, transform 0.12s",
    "& img": { width: "20px", height: "20px" },
    _hover: { background: "var(--md-sys-color-surface-bright, var(--md-sys-color-surface-container-highest))", transform: "translateY(-1px)" },
  },
});

/**
 * Open the Steam login popup
 */
export function openSteamLogin() {
  const width = 600;
  const height = 800;
  const left = window.screen.width / 2 - width / 2;
  const top = window.screen.height / 2 - height / 2;
  window.open(
    `${window.location.origin}/api/steam/login`,
    "Steam Login",
    `width=${width},height=${height},top=${top},left=${left},scrollbars=yes`,
  );
}
