import { createSignal } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { Bot } from "stoat.js";

import { createProfileResource } from "@revolt/client/resources";
import { useModals } from "@revolt/modal";
import { Column } from "@revolt/ui";

import { RowButton, SettingsCard, SettingsRow } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";
import { UserSummary } from "../account/index";
import { UserProfileEditor } from "../profile/UserProfileEditor";

/**
 * View a specific bot
 */
export function ViewBot(props: { bot: Bot }) {
  // `bot` will never change, so we don't care about reactivity here
  // eslint-disable-next-line solid/reactivity
  const profile = createProfileResource(props.bot.user!);
  const { openModal, showError } = useModals();
  const [submitting, setSubmitting] = createSignal(false);
  const [copied, setCopied] = createSignal<string>();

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
