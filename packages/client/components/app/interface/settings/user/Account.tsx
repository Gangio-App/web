import { AccountHealth } from "./AccountHealth";
import { Match, Show, Switch, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient, useClientLifecycle } from "@revolt/client";
import {
  createMfaResource,
  createOwnProfileResource,
} from "@revolt/client/resources";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Column, Row } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useSettingsNavigation } from "../Settings";
import { Callout, RowButton, SettingsCard, SettingsRow } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

import { UserSummary } from "./account/index";
import { genesisTierIcon, useGenesisTier, useGenesisTierName } from "@revolt/app/interface/GenesisIcon";
import { useNavigate } from "@revolt/routing";

/**
 * Account Page
 */
export function MyAccount() {
  const client = useClient();
  const profile = createOwnProfileResource();
  const { navigate } = useSettingsNavigation();

  return (
    <Column gap="lg">
      <UserSummary
        user={client().user!}
        bannerUrl={profile.data?.animatedBannerURL}
        onEdit={() => navigate("profile")}
        showBadges
      />
      <GenesisMembership />
      <SettingsSection id="info" title={<Trans>Account info</Trans>}>
        <EditAccount />
      </SettingsSection>
      <AccountHealth />
      <SettingsSection
        id="security"
        title={<Trans>Password & security</Trans>}
        description={<Trans>Keep your account safe with two-factor authentication.</Trans>}
      >
        <MultiFactorAuth />
      </SettingsSection>
      <SettingsSection
        id="status"
        title={<Trans>Account status</Trans>}
        description={<Trans>Take a break or leave for good.</Trans>}
      >
        <ManageAccount />
      </SettingsSection>
    </Column>
  );
}

/**
 * Your Genesis: tier and a way in, or what it gets you
 */
function GenesisMembership() {
  const client = useClient();
  const navigate = useNavigate();
  const { t } = useLingui();
  const tierOf = useGenesisTier();
  const tierName = useGenesisTierName();
  const tier = () => tierOf(client().user?.id);
  const settings = useSettingsNavigation();
  const { closeAll } = useModals();

  return (
    <SettingsCard>
      <SettingsRow
        icon="workspace_premium"
        tone="purple"
        title={
          <Show when={tier()} fallback={<Trans>Genesis</Trans>}>
            <span style={{ display: "inline-flex", "align-items": "center", gap: "8px" }}>
              <img src={genesisTierIcon(tier())} alt="" width={18} height={18} />
              <Trans>Genesis · {tierName(tier())}</Trans>
            </span>
          </Show>
        }
        description={
          <Show
            when={tier()}
            fallback={
              <Trans>4K screen share, 400 MB uploads, 4,000-character messages, 2 boosts and coins every month.</Trans>
            }
          >
            <Trans>Thanks for keeping Gangio free. Your perks are on.</Trans>
          </Show>
        }
        control={
          <RowButton
            onClick={() => {
              if (tier()) return settings.navigate("genesis");
              closeAll();
              navigate("/genesis");
            }}
          >{tier() ? t`Manage` : t`Get Genesis`}</RowButton>
        }
      />
    </SettingsCard>
  );
}

/**
 * Spotify Integration
 */
function SpotifyAccount() {
  const client = useClient();
  const { t } = useLingui();

  const linkSpotify = () => {
    const userId = client().user?.id;
    if (!userId) return;

    const clientId = import.meta.env.VITE_SPOTIFY_CLIENT_ID || "1c3e239518c74651a4e758e37be6947d";
    const callbackUrl = import.meta.env.VITE_SPOTIFY_CALLBACK || `${window.location.origin}/api/spotify/callback`;
    const redirectUri = encodeURIComponent(callbackUrl);
    const scope = encodeURIComponent("user-read-currently-playing");
    const authUrl = `https://accounts.spotify.com/authorize?client_id=${clientId}&response_type=code&redirect_uri=${redirectUri}&scope=${scope}&state=${userId}`;

    window.open(authUrl, "_blank", "width=600,height=800");
  };

  return (
    <SettingsCard>
      <SettingsRow
        icon="music_note"
        tone="green"
        title={t`Spotify`}
        description={t`Show what you're listening to on your profile.`}
        chevron
        onClick={linkSpotify}
      />
    </SettingsCard>
  );
}

/**
 * Edit account details
 */
function EditAccount() {
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const [email, setEmail] = createSignal("•••••••••••@•••••••••••");

  return (
    <SettingsCard>
      <SettingsRow
        icon="alternate_email"
        tone="blue"
        title={<Trans>Username</Trans>}
        description={client().user?.username}
        chevron
        onClick={() =>
          openModal({
            type: "edit_username",
            client: client(),
          })
        }
      />
      <SettingsRow
        icon="mail"
        title={<Trans>Email</Trans>}
        description={
          <Row>
            {email()}{" "}
            <Show when={email().startsWith("•")}>
              <a
                onClick={(event) => {
                  event.stopPropagation();
                  client().account.fetchEmail().then(setEmail);
                }}
              >
                {t`Reveal`}
              </a>
            </Show>
          </Row>
        }
        chevron
        onClick={() =>
          openModal({
            type: "edit_email",
            client: client(),
          })
        }
      />
      <SettingsRow
        icon="password"
        tone="amber"
        title={<Trans>Password</Trans>}
        description={"•••••••••"}
        chevron
        onClick={() =>
          openModal({
            type: "edit_password",
            client: client(),
          })
        }
      />
    </SettingsCard>
  );
}

/**
 * Multi-factor authentication
 */
function MultiFactorAuth() {
  const { t } = useLingui();
  const client = useClient();
  const mfa = createMfaResource();
  const { openModal, mfaFlow, mfaEnableTOTP, showError } = useModals();

  const loading = () => mfa.isLoading;
  const authenticatorOn = () => !!mfa.data?.authenticatorEnabled;
  const recoveryOn = () => !!mfa.data?.recoveryEnabled;
  const suggestSetup = () => !loading() && !authenticatorOn();

  /**
   * Show recovery codes
   */
  async function showRecoveryCodes() {
    const ticket = await mfaFlow(mfa.data!);

    ticket!.fetchRecoveryCodes().then((codes) =>
      openModal({
        type: "mfa_recovery",
        mfa: mfa.data!,
        codes,
      }),
    );
  }

  /**
   * Generate recovery codes
   */
  async function generateRecoveryCodes() {
    const ticket = await mfaFlow(mfa.data!);

    ticket!.generateRecoveryCodes().then((codes) =>
      openModal({
        type: "mfa_recovery",
        mfa: mfa.data!,
        codes,
      }),
    );
  }

  /**
   * Configure authenticator app
   */
  async function setupAuthenticatorApp() {
    const ticket = await mfaFlow(mfa.data!);
    const secret = await ticket!.generateAuthenticatorSecret();

    let success;
    while (!success) {
      try {
        const code = await mfaEnableTOTP(secret, client().user!.username);

        if (code) {
          await mfa.data!.enableAuthenticator(code);
          success = true;
        }
      } catch (err) {
        showError(err);
      }
    }
  }

  /**
   * Disable authenticator app
   */
  function disableAuthenticatorApp() {
    mfaFlow(mfa.data!).then((ticket) => ticket!.disableAuthenticator());
  }

  return (
    <Stack>
      <Show when={suggestSetup()}>
        <Callout>
          <Symbol size={24}>shield_person</Symbol>
          <div>
            <strong>
              <Trans>Turn on two-factor authentication</Trans>
            </strong>
            <Trans>
              One extra step at login keeps your account safe, even if someone
              learns your password. It takes about a minute.
            </Trans>
            <div class="cta">
              <RowButton data-kind="primary" onClick={setupAuthenticatorApp}>
                <Symbol size={16}>lock</Symbol>
                {t`Turn on 2FA`}
              </RowButton>
            </div>
          </div>
        </Callout>
      </Show>

      <SettingsCard>
        <SettingsRow
          icon="verified_user"
          tone={authenticatorOn() ? "green" : "amber"}
          title={<Trans>Authenticator app</Trans>}
          description={
            <Switch>
              <Match when={loading()}>
                <Trans>Checking your settings…</Trans>
              </Match>
              <Match when={authenticatorOn()}>
                <Trans>On. You get a 6-digit code at login.</Trans>
              </Match>
              <Match when={!authenticatorOn()}>
                <Trans>
                  Off. Turn it on to be the only one who can log in to your
                  account.
                </Trans>
              </Match>
            </Switch>
          }
          control={
            <Show
              when={authenticatorOn()}
              fallback={
                <RowButton
                  data-kind="primary"
                  disabled={loading()}
                  onClick={setupAuthenticatorApp}
                >
                  {t`Turn on`}
                </RowButton>
              }
            >
              <RowButton disabled={loading()} onClick={disableAuthenticatorApp}>
                {t`Turn off`}
              </RowButton>
            </Show>
          }
        />
        <SettingsRow
          icon="key"
          tone="purple"
          title={<Trans>Recovery codes</Trans>}
          description={
            <Switch>
              <Match when={loading()}>
                <Trans>Checking your settings…</Trans>
              </Match>
              <Match when={recoveryOn()}>
                <Trans>
                  Saved. Use one if you lose your authenticator app.
                </Trans>
              </Match>
              <Match when={!recoveryOn()}>
                <Trans>
                  Not set up. Codes get you back in if your app is gone.
                </Trans>
              </Match>
            </Switch>
          }
          control={
            <Show
              when={recoveryOn()}
              fallback={
                <RowButton
                  data-kind={authenticatorOn() || recoveryOn() ? undefined : "primary"}
                  disabled={loading()}
                  onClick={generateRecoveryCodes}
                >
                  {t`Create codes`}
                </RowButton>
              }
            >
              <RowButton onClick={showRecoveryCodes}>{t`View codes`}</RowButton>
            </Show>
          }
        />
      </SettingsCard>
    </Stack>
  );
}

/**
 * Manage account
 */
function ManageAccount() {
  const { t } = useLingui();
  const client = useClient();
  const mfa = createMfaResource();
  const { mfaFlow } = useModals();
  const { logout } = useClientLifecycle();

  const stillOwnServers = createMemo(
    () =>
      client().servers.filter((server) => server.owner?.self || false).length >
      0,
  );

  const state = useState();
  // the panel that explains disabling before you confirm
  const [confirming, setConfirming] = createSignal(false);
  const until = () =>
    new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toLocaleDateString(undefined, {
      day: "numeric",
      month: "long",
      year: "numeric",
    });

  /**
   * Disable account: tell the panel first (that's what gives the 60 days
   * and the emails), then let the API turn it off
   */
  function disableAccount() {
    mfaFlow(mfa.data!).then(async (ticket) => {
      if (!ticket) return;
      await fetch("/api/account/public/disabling", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: state.auth.getSession()?.token }),
      }).catch(() => {});
      await ticket.disableAccount();
      logout();
    });
  }

  /**
   * Delete account
   */
  function deleteAccount() {
    mfaFlow(mfa.data!).then((ticket) =>
      ticket!.deleteAccount().then(() => logout()),
    );
  }

  return (
    <SettingsCard>
      <SettingsRow
        icon="block"
        tone="red"
        title={<Trans>Disable account</Trans>}
        description={
          <Trans>
            Take a break. You have 60 days to sign back in and reactivate it, then it's deleted.
          </Trans>
        }
        control={
          <Show when={!confirming()}>
            <RowButton data-kind="danger" disabled={mfa.isLoading} onClick={() => setConfirming(true)}>
              {t`Disable`}
            </RowButton>
          </Show>
        }
      />
      <Show when={confirming()}>
        <Explain>
          <strong>
            <Trans>What happens when you disable your account</Trans>
          </strong>
          <ul>
            <li>
              <Symbol size={18}>visibility_off</Symbol>
              <span>
                <Trans>You're signed out everywhere, and people can't see your profile, message you or add you.</Trans>
              </span>
            </li>
            <li>
              <Symbol size={18}>inventory_2</Symbol>
              <span>
                <Trans>Your messages, servers, friends, coins and Genesis stay as they are while it's off.</Trans>
              </span>
            </li>
            <li>
              <Symbol size={18}>restart_alt</Symbol>
              <span>
                <Trans>To come back, sign in with your email and password before {until()} and choose Reactivate.</Trans>
              </span>
            </li>
            <li>
              <Symbol size={18}>delete_forever</Symbol>
              <span>
                <Trans>If you don't, your account and its data are deleted for good after that date.</Trans>
              </span>
            </li>
            <li>
              <Symbol size={18}>mail</Symbol>
              <span>
                <Trans>We email you now, a week before the deletion, and when it happens.</Trans>
              </span>
            </li>
          </ul>
          <div class="actions">
            <RowButton onClick={() => setConfirming(false)}>{t`Cancel`}</RowButton>
            <RowButton data-kind="danger" disabled={mfa.isLoading} onClick={disableAccount}>
              {t`Disable my account`}
            </RowButton>
          </div>
        </Explain>
      </Show>
      <SettingsRow
        icon="delete"
        tone="red"
        title={
          <Switch fallback={<Trans>Delete account</Trans>}>
            <Match when={stillOwnServers()}>
              <Trans>Delete account (not available)</Trans>
            </Match>
          </Switch>
        }
        description={
          <Switch
            fallback={
              <Trans>
                Your account and all of your data (including your messages and
                friends list) will be queued for deletion. A confirmation email
                will be sent - you can cancel this within 7 days by contacting
                support.
              </Trans>
            }
          >
            <Match when={stillOwnServers()}>
              <Trans>
                You cannot delete your account until your servers are deleted
                or transferred.
              </Trans>
            </Match>
          </Switch>
        }
        control={
          <RowButton
            data-kind="danger"
            disabled={mfa.isLoading || stillOwnServers()}
            onClick={deleteAccount}
          >
            {t`Delete`}
          </RowButton>
        }
      />
    </SettingsCard>
  );
}

const Explain = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px 18px",
    borderTop: "1px solid var(--gangio-divider)",
    animation: "gangioFadeUp 0.3s cubic-bezier(.22,1,.36,1) both",
    "& strong": { fontSize: "14px", fontWeight: 700 },
    "& ul": { margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "10px" },
    "& li": {
      display: "flex",
      gap: "10px",
      alignItems: "flex-start",
      fontSize: "13.5px",
      lineHeight: 1.45,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& li > :first-child": { flexShrink: 0, marginTop: "1px", color: "var(--md-sys-color-on-surface)" },
    "& .actions": { display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" },
  },
});

const Stack = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    "& .cta": { marginTop: "10px" },
  },
});
