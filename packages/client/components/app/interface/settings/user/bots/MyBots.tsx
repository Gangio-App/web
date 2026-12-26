import { ErrorBoundary, For, Show, Suspense } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";

import { useClient } from "@revolt/client";
import { createOwnBotsResource } from "@revolt/client/resources";
import { useModals } from "@revolt/modal";
import { Avatar, CircularProgress, Column } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EmptyNote, ListItem, PrimaryButton } from "../../_layout/Fields";
import { Callout, SettingsCard, SettingsRow } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";
import { useSettingsNavigation } from "../../Settings";

/**
 * View all owned bots
 */
export function MyBots() {
  const client = useClient();
  const { openModal } = useModals();
  const { navigate } = useSettingsNavigation();
  const bots = createOwnBotsResource();

  const create = () =>
    openModal({
      type: "create_bot",
      client: client(),
      onCreate(bot) {
        navigate(`bots/${bot.id}`);
      },
    });

  return (
    <Column gap="lg">
      <Callout>
        <Symbol size={24}>smart_toy</Symbol>
        <div>
          <strong>
            <Trans>Build your own bot</Trans>
          </strong>
          <Trans>
            Bots can moderate, play music, run games and more. Your bot is subject to the Acceptable Usage Policy.
          </Trans>
          <p><a href="/developers" target="_blank" rel="noopener noreferrer"><Trans>Bot documentation</Trans> ↗</a></p>
        </div>
      </Callout>

      <SettingsSection
        id="bots"
        title={<Trans>Your bots</Trans>}
      >
        <div>
          <PrimaryButton type="button" onClick={create}>
            <Symbol size={20}>add</Symbol>
            <Trans>Create bot</Trans>
          </PrimaryButton>
        </div>
        <ErrorBoundary
          fallback={
            <SettingsCard>
              <EmptyNote icon="error" title={<Trans>Couldn't load your bots</Trans>} />
            </SettingsCard>
          }
        >
          <Suspense fallback={<CircularProgress />}>
            <SettingsCard>
              <Show
                when={bots.data?.length}
                fallback={
                  <EmptyNote
                    icon="smart_toy"
                    title={<Trans>No bots yet</Trans>}
                    text={<Trans>Create one and it shows up here.</Trans>}
                  />
                }
              >
                <For each={bots.data}>
                  {(bot) => (
                    <ListItem
                      media={
                        <Avatar src={bot.user!.animatedAvatarURL} size={40} fallback={bot.user!.displayName} />
                      }
                      title={bot.user!.displayName}
                      subtitle={
                        <Show when={bot.public} fallback={<Trans>Private</Trans>}>
                          <Trans>Public</Trans>
                        </Show>
                      }
                      actions={<Symbol size={20}>chevron_right</Symbol>}
                      onClick={() => navigate(`bots/${bot.id}`)}
                    />
                  )}
                </For>
              </Show>
            </SettingsCard>
          </Suspense>
        </ErrorBoundary>
      </SettingsSection>

      <SettingsSection id="docs" title={<Trans>Learn</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="library_books"
            tone="blue"
            title={<Trans>Developer documentation</Trans>}
            description={<Trans>Learn more about how to create bots on Gangio.</Trans>}
            chevron
            onClick={() => window.open("https://developers.gangio.pro", "_blank")}
          />
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}
