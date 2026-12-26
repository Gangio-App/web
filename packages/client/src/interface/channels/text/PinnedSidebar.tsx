import { usePinAction } from "@revolt/app/menus/MessageActions";
import { For, Match, Show, Switch, onMount, onCleanup } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { Trans } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import { Channel } from "stoat.js";
import { css } from "styled-system/css";

import { Message } from "@revolt/app";
import { useModals } from "@revolt/modal";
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
export function PinnedSidebar(props: { channel: Channel; anchor: HTMLElement; onClose: () => void }) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { showError } = useModals();
  let popup!: HTMLDivElement;
  onMount(() => {
    const place = () => {
      const r = props.anchor.getBoundingClientRect();
      popup.style.right = Math.max(10, Math.min(innerWidth - popup.offsetWidth - 10, innerWidth - r.right)) + "px";
      popup.style.top = Math.max(10, Math.min(innerHeight - popup.offsetHeight - 10, r.bottom + 8)) + "px";
    };
    const outside = (e: PointerEvent) => {
      if ((e.target as Element)?.closest?.(".gangio-message-prompt")) return;
      if (!popup.contains(e.target as Node) && !props.anchor.contains(e.target as Node)) props.onClose();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      props.onClose();
      props.anchor.querySelector("button")?.focus({ preventScroll: true });
    };
    place();
    popup.style.visibility = "visible";
    popup.focus({ preventScroll: true });
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", escape, true);
    window.addEventListener("resize", place);
    onCleanup(() => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", place);
    });
  });
  const changePin = usePinAction();

  const key = () => ["search", props.channel.id, { pinned: true }, "pins"];

  const query = useQuery(() => ({
    queryKey: key(),
    staleTime: 0,
    refetchOnWindowFocus: false,
    queryFn: () =>
      props.channel
        .searchWithUsers({ pinned: true, sort: "Latest" })
        .then((result) => result.messages),
  }));

  const pinnedCount = () => {
    const count = query.data?.length ?? 0;
    return t`${count} pinned in this channel`;
  };

  const canUnpin = () => props.channel.type === "DirectMessage" || props.channel.havePermission("ManageMessages");


  return (
    <div class="gangio-pins" style={{visibility:"hidden"}} ref={popup} tabIndex={-1} role="dialog" aria-label={t`Pinned messages`}>
    <Panel>
      <Header>
        <HeaderIcon>
          <Symbol size={20}>keep</Symbol>
        </HeaderIcon>
        <div class={css({ flexGrow: 1, minWidth: 0 })}>
          <Title>
            <Trans>Pinned messages</Trans>
          </Title>
          <Show when={query.data} fallback={<Sub>Loading pins…</Sub>}>
            <Sub>{pinnedCount()}</Sub>
          </Show>
        </div>
        <CloseButton onClick={props.onClose} aria-label={t`Close`}>
          <Symbol size={18}>close</Symbol>
        </CloseButton>
      </Header>

      <Switch>
        <Match when={query.isError}>
          <Center><ActionButton onClick={() => query.refetch()}>Could not load pins. Retry</ActionButton></Center>
        </Match>
        <Match when={query.isPending}>
          <Center>
            <CircularProgress />
          </Center>
        </Match>
        <Match when={query.data && query.data.length === 0}>
          <Empty data-no-pins="">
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
                <Card data-pin-card="">
                  <Body>
                    <Message message={message} isLink />
                  </Body>
                  <Actions data-pin-actions="">
                    <ActionButton onClick={() => { props.onClose(); navigate(message.path); }}>
                      <Symbol size={16}>arrow_outward</Symbol>
                      <Trans>Jump</Trans>
                    </ActionButton>
                    <Show when={canUnpin()}>
                      <ActionButton data-danger onClick={(event) => changePin(message, false, event.shiftKey, showError)}>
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
    </div>
  );
}
