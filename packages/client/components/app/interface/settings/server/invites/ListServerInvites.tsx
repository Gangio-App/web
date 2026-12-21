import { For, Match, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useQuery, useQueryClient } from "@tanstack/solid-query";
import { Channel, Server, ServerInvite } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import { Avatar, CircularProgress } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EmptyNote, IconAction, ListItem, PrimaryButton, SearchBox, Toolbar } from "../../_layout/Fields";
import { SettingsCard } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

/**
 * List and revoke server invites
 */
export function ListServerInvites(props: { server: Server; channel?: Channel }) {
  const { t } = useLingui();
  const client = useQueryClient();
  const { showError, openModal } = useModals();
  const [search, setSearch] = createSignal("");
  const [copied, setCopied] = createSignal<string>();

  const query = useQuery(() => ({
    queryKey: ["invites", props.server.id],
    queryFn: () => props.server.fetchInvites() as Promise<ServerInvite[]>,
  }));

  const noChannels = () => !props.server.defaultChannel || props.server.channels.length == 0;

  async function deleteInvite(invite: ServerInvite) {
    if (!props.server.havePermission("ManageServer") ||
        (props.channel && invite.channelId !== props.channel.id) ||
        !window.confirm(t`Revoke this invite? The link will stop working immediately.`)) return;
    try {
      await invite.delete();
      client.setQueryData(
        ["invites", props.server.id],
        (query.data ?? []).filter((entry) => entry.id !== invite.id),
      );
    } catch (error) {
      showError(error);
    }
  }

  function createInvite() {
    const channel = props.channel || props.server.defaultChannel || props.server.channels[0];
    if (channel) openModal({ type: "create_invite", channel });
  }

  function copy(code: string) {
    navigator.clipboard.writeText(`${location.origin}/invite/${code}`);
    setCopied(code);
    setTimeout(() => copied() === code && setCopied(), 1500);
  }

  const invites = () => {
    const q = search().trim().toLowerCase();
    const list = (query.data ?? []).filter(i => !props.channel || i.channelId === props.channel.id);
    return q
      ? list.filter(
          (i) =>
            i.id.toLowerCase().includes(q) ||
            (i.creator?.displayName ?? "").toLowerCase().includes(q) ||
            (i.channel?.name ?? "").toLowerCase().includes(q),
        )
      : list;
  };

  return (
    <Page>
      <SettingsSection
        id="invites"
        title={<Trans>Invites</Trans>}
        description={props.channel ? <Trans>Active invite links for this channel.</Trans> : <Trans>Every active invite link to this server. Revoke one and it stops working right away.</Trans>}
      >
        <Toolbar>
          <SearchBox placeholder={t`Search by code, person or channel`} value={search()} onInput={(e) => setSearch(e.currentTarget.value)} />
          <PrimaryButton
            onClick={createInvite}
            disabled={props.channel ? !props.channel.havePermission("InviteOthers") : noChannels()}
            use:floating={{
              tooltip: noChannels() ? { content: t`Create a channel before inviting others!`, placement: "bottom" } : undefined,
            }}
          >
            <Symbol size={18}>add_link</Symbol>
            <Trans>Create invite</Trans>
          </PrimaryButton>
        </Toolbar>

        <SettingsCard>
          <Switch>
            <Match when={query.isLoading}>
              <div class="loading">
                <CircularProgress />
              </div>
            </Match>
            <Match when={!invites().length}>
              <EmptyNote
                icon="link_off"
                title={search() ? <Trans>No invites match</Trans> : <Trans>No invites yet</Trans>}
                text={search() ? undefined : <Trans>Create an invite to bring people into your server.</Trans>}
              />
            </Match>
            <Match when={invites().length}>
              <For each={invites()}>
                {(item) => (
                  <ListItem
                    media={<Avatar src={item.creator?.animatedAvatarURL} fallback={item.creator?.displayName} size={36} />}
                    title={<span class="code">{item.id}</span>}
                    subtitle={
                      <>
                        {item.creator?.displayName ?? t`Unknown user`}
                        <span class="sep">·</span>#{item.channel?.name ?? "?"}
                      </>
                    }
                    actions={
                      <>
                        <IconAction
                          use:floating={{ tooltip: { placement: "top", content: copied() === item.id ? t`Copied!` : t`Copy link` } }}
                          onClick={() => copy(item.id)}
                        >
                          <Symbol size={18}>{copied() === item.id ? "check" : "content_copy"}</Symbol>
                        </IconAction>
                        <IconAction
                          data-danger
                          use:floating={{ tooltip: { placement: "top", content: t`Revoke invite` } }}
                          onClick={() => deleteInvite(item)}
                        >
                          <Symbol size={18}>delete</Symbol>
                        </IconAction>
                      </>
                    }
                  />
                )}
              </For>
            </Match>
          </Switch>
        </SettingsCard>
      </SettingsSection>
    </Page>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    "& .loading": { display: "grid", placeItems: "center", padding: "32px" },
    "& .code": { fontFamily: "var(--fonts-monospace, monospace)", letterSpacing: "0.02em" },
    "& .sep": { margin: "0 6px", opacity: 0.6 },
  },
});
