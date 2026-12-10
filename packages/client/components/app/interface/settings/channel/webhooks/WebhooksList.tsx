import { For, Show, createMemo, createSignal, onMount } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Avatar, CircularProgress } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ChannelSettingsProps } from "../../ChannelSettings";
import { useSettingsNavigation } from "../../Settings";
import { EmptyNote, ListItem, PrimaryButton } from "../../_layout/Fields";
import { SettingsCard } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

/**
 * Webhooks of a channel
 */
export function WebhooksList(props: ChannelSettingsProps) {
  const client = useClient();
  const { openModal } = useModals();
  const { navigate } = useSettingsNavigation();
  const [loading, setLoading] = createSignal(false);

  const webhooks = createMemo(() => client().channelWebhooks.filter((w) => w.channelId === props.channel.id));

  onMount(() => {
    if (!webhooks().length) {
      setLoading(true);
      Promise.resolve(props.channel.fetchWebhooks()).finally(() => setLoading(false));
    }
  });

  function create() {
    openModal({
      type: "create_webhook",
      channel: props.channel,
      callback(webhookId) {
        navigate(`webhooks/${webhookId}`);
      },
    });
  }

  return (
    <Page>
      <SettingsSection
        id="webhooks"
        title={<Trans>Webhooks</Trans>}
        description={<Trans>Let other apps and bots post messages into this channel through a secret URL.</Trans>}
      >
        <div class="top">
          <PrimaryButton onClick={create}>
            <Symbol size={18}>add</Symbol>
            <Trans>Create webhook</Trans>
          </PrimaryButton>
        </div>

        <SettingsCard>
          <Show
            when={!loading()}
            fallback={
              <div class="loading">
                <CircularProgress />
              </div>
            }
          >
            <For
              each={webhooks()}
              fallback={
                <EmptyNote
                  icon="webhook"
                  title={<Trans>No webhooks yet</Trans>}
                  text={<Trans>Create one to connect things like GitHub or a bot to this channel.</Trans>}
                />
              }
            >
              {(webhook) => (
                <ListItem
                  media={<Avatar src={webhook.avatarURL} fallback={webhook.name} size={36} />}
                  title={webhook.name}
                  subtitle={webhook.id}
                  actions={<Symbol size={20}>chevron_right</Symbol>}
                  onClick={() => navigate(`webhooks/${webhook.id}`)}
                />
              )}
            </For>
          </Show>
        </SettingsCard>
      </SettingsSection>
    </Page>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    "& .top": { display: "flex", justifyContent: "flex-end" },
    "& .loading": { display: "grid", placeItems: "center", padding: "32px" },
  },
});
