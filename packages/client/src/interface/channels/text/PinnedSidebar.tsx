import { For, Match, Show, Switch } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { Trans } from "@lingui-solid/solid/macro";
import { useQuery, useQueryClient } from "@tanstack/solid-query";
import { Channel } from "stoat.js";
import { css } from "styled-system/css";

import { Message } from "@revolt/app";
import { useNavigate } from "@revolt/routing";
import { CircularProgress } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import {
  ActionButton,
  Actions,
  Body,
  Card,
  Center,
  CloseButton,
  Empty,
  EmptyIcon,
  EmptyText,
  EmptyTitle,
  Header,
  HeaderIcon,
  List,
  Panel,
  Sub,
  Title,
} from "./SidebarParts";

/**
 * Pinned messages panel
 */
export function PinnedSidebar(props: { channel: Channel; onClose: () => void }) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const client = useQueryClient();

  const key = () => ["search", props.channel.id, { pinned: true }, "pins"];

  const query = useQuery(() => ({
    queryKey: key(),
    queryFn: () =>
      props.channel
        .searchWithUsers({ pinned: true, sort: "Latest" })
        .then((result) => result.messages),
  }));

  const pinnedCount = () => {
    const count = query.data?.length ?? 0;
    return t`${count} pinned in this channel`;
  };

  const canUnpin = () => props.channel.havePermission("ManageMessages");

  async function unpin(message: { unpin: () => Promise<unknown> }) {
    await message.unpin();
    client.invalidateQueries({ queryKey: key() });
  }

  return (
    <Panel>
      <Header>
        <HeaderIcon>
          <Symbol size={20}>keep</Symbol>
        </HeaderIcon>
        <div class={css({ flexGrow: 1, minWidth: 0 })}>
          <Title>
            <Trans>Pinned messages</Trans>
          </Title>
          <Show when={query.data}>
            <Sub>{pinnedCount()}</Sub>
          </Show>
        </div>
        <CloseButton onClick={props.onClose} aria-label={t`Close`}>
          <Symbol size={18}>close</Symbol>
        </CloseButton>
      </Header>

      <Switch>
        <Match when={query.isPending}>
          <Center>
            <CircularProgress />
          </Center>
        </Match>
        <Match when={query.data && query.data.length === 0}>
          <Empty>
            <EmptyIcon>
              <Symbol size={26}>keep</Symbol>
            </EmptyIcon>
            <EmptyTitle>
              <Trans>Nothing pinned yet</Trans>
            </EmptyTitle>
            <EmptyText>
              <Trans>
                Pin important messages from the message menu and they'll show up
                here for everyone.
              </Trans>
            </EmptyText>
          </Empty>
        </Match>
        <Match when={query.data}>
          <List>
            <For each={query.data}>
              {(message) => (
                <Card>
                  <Body>
                    <Message message={message} isLink />
                  </Body>
                  <Actions>
                    <ActionButton onClick={() => navigate(message.path)}>
                      <Symbol size={16}>arrow_outward</Symbol>
                      <Trans>Jump</Trans>
                    </ActionButton>
                    <Show when={canUnpin()}>
                      <ActionButton data-danger onClick={() => unpin(message)}>
                        <Symbol size={16}>keep_off</Symbol>
                        <Trans>Unpin</Trans>
                      </ActionButton>
                    </Show>
                  </Actions>
                </Card>
              )}
            </For>
          </List>
        </Match>
      </Switch>
    </Panel>
  );
}
