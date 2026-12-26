import { For, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Bot } from "stoat.js";

import { createProfileResource } from "@revolt/client/resources";
import {
  BOT_DATA_ACCESS_SCOPES,
  BOT_PERMISSION_SCOPES,
} from "@revolt/common/lib/botScopes";
import { useModals } from "@revolt/modal";
import { Column, TextField } from "@revolt/ui";

import { RowButton, SettingsCard, SettingsRow, Toggle } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";
import { UserSummary } from "../account/index";
import { UserProfileEditor } from "../profile/UserProfileEditor";

/**
 * View a specific bot
 */
export function ViewBot(props: { bot: Bot }) {
  const { t, i18n } = useLingui();
  // `bot` will never change, so we don't care about reactivity here
  // eslint-disable-next-line solid/reactivity
  const profile = createProfileResource(props.bot.user!);
  const { openModal, showError } = useModals();
  const [submitting, setSubmitting] = createSignal(false);
  const [savingScopes, setSavingScopes] = createSignal(false);
  const [copied, setCopied] = createSignal<string>();
  const [privacyUrl, setPrivacyUrl] = createSignal(props.bot.privacyPolicyUrl ?? "");
  const [termsUrl, setTermsUrl] = createSignal(props.bot.termsOfServiceUrl ?? "");

  async function submitToDiscover() {
    if (props.bot.discoverable || submitting()) return;
    setSubmitting(true);
    try {
      if (!props.bot.public) await props.bot.edit({ public: true });
      await props.bot.edit({ discoverable: true });
    } catch (err) {
      showError(err);
    } finally {
      setSubmitting(false);
    }
  }

  /**
   * Turn one requested scope on or off and save it on the bot
   */
  async function toggleScope(field: "permissions" | "data_access", key: string) {
    if (savingScopes()) return;

    const current = field === "permissions" ? props.bot.permissions : props.bot.dataAccess;
    const next = current.includes(key)
      ? current.filter((item) => item !== key)
      : [...current, key];

    setSavingScopes(true);
    try {
      await props.bot.edit({ [field]: next });
    } catch (err) {
      showError(err);
    } finally {
      setSavingScopes(false);
    }
  }

  /**
   * Save a policy link on the bot. An empty value removes the link.
   */
  async function saveLink(field: "privacy_policy_url" | "terms_of_service_url") {
    const isPrivacy = field === "privacy_policy_url";
    const value = (isPrivacy ? privacyUrl() : termsUrl()).trim();
    const current = (isPrivacy ? props.bot.privacyPolicyUrl : props.bot.termsOfServiceUrl) ?? "";
    if (value === current || savingScopes()) return;

    if (value && !/^https?:\/\/\S+$/i.test(value)) {
      showError(new Error(t`Use a link that starts with http:// or https://`));
      return;
    }

    setSavingScopes(true);
    try {
      await props.bot.edit({ [field]: value });
    } catch (err) {
      (isPrivacy ? setPrivacyUrl : setTermsUrl)(current);
      showError(err);
    } finally {
      setSavingScopes(false);
    }
  }

  function copy(key: string, text: string) {
    void navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => copied() === key && setCopied(undefined), 1500);
  }

  const CopyButton = (p: { id: string; text: string }) => (
    <RowButton type="button" onClick={() => copy(p.id, p.text)}>
      {copied() === p.id ? <Trans>Copied</Trans> : <Trans>Copy</Trans>}
    </RowButton>
  );

  return (
    <Column gap="lg">
      <UserSummary user={props.bot.user!} showBadges bannerUrl={profile.data?.animatedBannerURL} />

      <SettingsSection id="profile" title={<Trans>Profile</Trans>}>
        <UserProfileEditor user={props.bot.user!} />
      </SettingsSection>

      <SettingsSection id="share" title={<Trans>Share</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="person_add"
            title={<Trans>Invite bot</Trans>}
            description={<Trans>Add it to one of your servers or groups.</Trans>}
            chevron
            onClick={() => openModal({ type: "add_bot", invite: props.bot.publicBot })}
          />
          <SettingsRow
            icon="link"
            title={<Trans>Invite link</Trans>}
            control={<CopyButton id="url" text={new URL(`/bot/${props.bot.id}`, window.origin).toString()} />}
          />
          <SettingsRow
            icon="public"
            tone="blue"
            title={<Trans>Submit to Discover</Trans>}
            description={
              props.bot.discoverable ? (
                <Trans>Already listed in Discover.</Trans>
              ) : (
                <Trans>Allow others to add your bot to their servers from Discover.</Trans>
              )
            }
            control={
              <RowButton
                type="button"
                data-kind="primary"
                disabled={props.bot.discoverable || submitting()}
                onClick={submitToDiscover}
              >
                <Trans>Submit</Trans>
              </RowButton>
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="scopes"
        title={<Trans>Requested scopes</Trans>}
        description={<Trans>What people see before they add your bot.</Trans>}
      >
        <SettingsCard>
          <For each={BOT_DATA_ACCESS_SCOPES}>
            {(scope) => (
              <SettingsRow
                icon={scope.icon}
                tone="purple"
                title={i18n()._(scope.title)}
                description={i18n()._(scope.description)}
                control={
                  <Toggle
                    label={i18n()._(scope.title)}
                    checked={props.bot.dataAccess.includes(scope.key)}
                    disabled={savingScopes()}
                    onChange={() => void toggleScope("data_access", scope.key)}
                  />
                }
              />
            )}
          </For>
        </SettingsCard>
        <SettingsCard>
          <For each={BOT_PERMISSION_SCOPES}>
            {(scope) => (
              <SettingsRow
                title={i18n()._(scope.title)}
                description={i18n()._(scope.description)}
                control={
                  <Toggle
                    label={i18n()._(scope.title)}
                    checked={props.bot.permissions.includes(scope.key)}
                    disabled={savingScopes()}
                    onChange={() => void toggleScope("permissions", scope.key)}
                  />
                }
              />
            )}
          </For>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="policy"
        title={<Trans>Privacy policy</Trans>}
        description={<Trans>Shown on the invite screen. Leave it empty if you do not have one.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="policy"
            tone="blue"
            title={<Trans>Privacy policy link</Trans>}
            below={
              <div style={{ display: "flex", gap: "8px", "align-items": "center" }}>
                <TextField
                  style={{ flex: 1 }}
                  value={privacyUrl()}
                  placeholder="https://example.com/privacy"
                  onInput={(e) => setPrivacyUrl(e.currentTarget.value)}
                  onKeyUp={(e) => e.key === "Enter" && void saveLink("privacy_policy_url")}
                />
                <RowButton type="button" onClick={() => void saveLink("privacy_policy_url")}>
                  <Trans>Save</Trans>
                </RowButton>
              </div>
            }
          />
          <SettingsRow
            icon="gavel"
            tone="blue"
            title={<Trans>Terms of service link</Trans>}
            below={
              <div style={{ display: "flex", gap: "8px", "align-items": "center" }}>
                <TextField
                  style={{ flex: 1 }}
                  value={termsUrl()}
                  placeholder="https://example.com/terms"
                  onInput={(e) => setTermsUrl(e.currentTarget.value)}
                  onKeyUp={(e) => e.key === "Enter" && void saveLink("terms_of_service_url")}
                />
                <RowButton type="button" onClick={() => void saveLink("terms_of_service_url")}>
                  <Trans>Save</Trans>
                </RowButton>
              </div>
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="keys" title={<Trans>Keys</Trans>} description={<Trans>Never share your token.</Trans>}>
        <SettingsCard>
          <SettingsRow icon="tag" title={<Trans>Bot ID</Trans>} control={<CopyButton id="id" text={props.bot.id} />} />
          <SettingsRow icon="key" tone="amber" title={<Trans>Token</Trans>} control={<CopyButton id="token" text={props.bot.token} />} />
          <SettingsRow
            icon="autorenew"
            tone="amber"
            title={<Trans>Reset token</Trans>}
            description={<Trans>Generate a new token if it gets lost or leaked.</Trans>}
            chevron
            onClick={() => openModal({ type: "reset_bot_token", bot: props.bot })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="danger" title={<Trans>Danger zone</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="delete"
            tone="red"
            title={<Trans>Delete bot</Trans>}
            description={<Trans>This can't be undone.</Trans>}
            control={
              <RowButton
                type="button"
                data-kind="danger"
                onClick={() => openModal({ type: "delete_bot", bot: props.bot })}
              >
                <Trans>Delete</Trans>
              </RowButton>
            }
          />
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}
