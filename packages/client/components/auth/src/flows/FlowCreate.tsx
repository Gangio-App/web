import { Trans, useLingui } from "@lingui-solid/solid/macro";

import { useApi, useClient, useClientLifecycle } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { useNavigate, useParams, useSearchParams } from "@revolt/routing";
import { Column } from "@revolt/ui";

import { onCleanup, onMount, Show } from "solid-js";
import { FlowTitle } from "./Flow";
import { setFlowCheckEmail } from "./FlowCheck";
import { Fields, Form } from "./Form";
import {
  AltLink,
  DateOfBirth,
  MIN_AGE,
  PENDING_DOB_KEY,
  Primary,
  SteamLogin,
  TermsCheck,
  ageOf,
  dobFrom,
  openSteamLogin,
} from "./AuthUI";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { TransitionType } from "@revolt/client/Controller";

/**
 * Flow for creating a new account
 */
export default function FlowCreate() {
  const { t } = useLingui();
  const api = useApi();
  const getClient = useClient();
  const navigate = useNavigate();
  const { code } = useParams();
  const [searchParams] = useSearchParams();
  const state = useState();
  const { lifecycle, login } = useClientLifecycle();
  const modals = useModals();

  /**
   * Persist a referral code (referrer userId) so we can claim it after login.
   * Accepts ?ref=<userId> query param, or treats /login/create/:code as a
   * referral when invite-only is disabled (so the same shareable URL works
   * in both cases).
   */
  onMount(() => {
    try {
      const refParam = (searchParams as { ref?: string }).ref;
      if (refParam && typeof refParam === "string") {
        localStorage.setItem("pending_referrer_id", refParam.trim());
        return;
      }

      // Fallback: treat /login/create/:code as a referral when not invite-only.
      // ULIDs are 26 chars [0-9A-HJKMNP-TV-Z] and we never use them as invite codes.
      const cl = getClient();
      const inviteOnly = cl.configured() ? cl.configuration?.features.invite_only : false;
      if (
        !inviteOnly &&
        typeof code === "string" &&
        /^[0-9A-HJKMNP-TV-Z]{26}$/i.test(code)
      ) {
        localStorage.setItem("pending_referrer_id", code.toUpperCase());
      }
    } catch {
      /* ignore storage errors */
    }
  });

  /**
   * Listen for Steam login messages
   */
  const handleMessage = (event: MessageEvent) => {
    if (event.data?.type === "STEAM_LOGIN_SUCCESS") {
      const { session } = event.data;
      const createdSession = {
        ...session,
        valid: false,
      };
      state.auth.setSession(createdSession);
      lifecycle.transition({
        type: TransitionType.LoginUncached,
        session: createdSession,
      });
    }
  };

  window.addEventListener("message", handleMessage);
  onCleanup(() => window.removeEventListener("message", handleMessage));

  /**
   * Create an account
   * @param data Form Data
   */
  async function create(data: FormData) {
    const email = data.get("email") as string;
    const password = data.get("new-password") as string;
    const captcha = data.get("captcha") as string;
    const invite = data.get("invite") as string;

    const dob = dobFrom(data);
    if (!dob) throw new Error(t`Please enter a valid date of birth.`);
    if (ageOf(dob) < MIN_AGE) throw new Error(t`Sorry, you need to be 13 or older to use Gangio.`);
    if (!data.get("terms")) throw new Error(t`Please agree to the Terms of Service and Privacy Policy.`);

    await api.post("/auth/account/create", {
      email,
      password,
      captcha,
      ...(invite ? { invite } : {}),
    });

    try {
      localStorage.setItem(PENDING_DOB_KEY, dob);
    } catch {
      /* ignore storage errors */
    }

    // Sign straight in: the account works right away and the email is
    // confirmed later with a code (until then some features stay locked).
    try {
      await fetch("/api/verify/public/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      await login({ email, password }, modals, () => Promise.reject("Cancelled"));
      navigate("/login/auth", { replace: true });
    } catch {
      // Older servers still need the emailed link.
      setFlowCheckEmail(email);
      navigate("/login/check", { replace: true });
    }
  }

  const isInviteOnly = () => {
    const client = getClient();
    if (client.configured()) {
      return client.configuration?.features.invite_only;
    }
    return false;
  };

  return (
    <>
      <FlowTitle subtitle={<Trans>Join your friends on Gangio. It's free.</Trans>}>
        <Trans>Create an account</Trans>
      </FlowTitle>
      <Form onSubmit={create} captcha={CONFIGURATION.HCAPTCHA_SITEKEY || true}>
        <Column gap="md">
          <Fields fields={["email", "new-password"]} />
          <Show when={isInviteOnly()}>
            <Fields fields={[{ field: "invite", value: code, disabled: code?.length > 0 }]} />
          </Show>
          <DateOfBirth />
          <TermsCheck />
        </Column>
        <Primary type="submit">
          <Trans>Create account</Trans>
        </Primary>
      </Form>

      <AltLink>
        <Trans>Already have an account?</Trans>{" "}
        <a href="/login/auth">
          <Trans>Log in</Trans>
        </a>
      </AltLink>

      <SteamLogin onClick={openSteamLogin} />

      {import.meta.env.DEV && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            background: "white",
            color: "black",
            cursor: "pointer",
          }}
          onClick={() => {
            setFlowCheckEmail("example@gangio.pro");
            navigate("/login/check", { replace: true });
          }}
        >
          Mock Submission
        </div>
      )}
    </>
  );
}
