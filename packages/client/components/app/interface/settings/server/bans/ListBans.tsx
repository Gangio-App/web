import { For, Match, Switch, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useQuery, useQueryClient } from "@tanstack/solid-query";
import { Server, ServerBan } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import { Avatar, CircularProgress } from "@revolt/ui";

import { EmptyNote, ListItem, SearchBox, Toolbar } from "../../_layout/Fields";
import { RowButton, SettingsCard } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

/**
 * List and pardon server bans
 */
export function ListServerBans(props: { server: Server }) {
  const { t } = useLingui();
  const client = useQueryClient();
  const { showError } = useModals();
  const [search, setSearch] = createSignal("");

  const query = useQuery(() => ({
    queryKey: ["bans", props.server.id],
    queryFn: () => props.server.fetchBans() as Promise<ServerBan[]>,
  }));

  async function pardon(ban: ServerBan) {
    try {
      await ban.pardon();
      client.setQueryData(
        ["bans", props.server.id],
        (query.data ?? []).filter((entry) => entry.id.user !== ban.id.user),
      );
    } catch (error) {
      showError(error);
    }
  }

  const bans = createMemo(() => {
    const q = search().trim().toLowerCase();
    const list = query.data ?? [];
    return q
      ? list.filter(
          (b) =>
            (b.user?.username ?? "").toLowerCase().includes(q) ||
            (b.reason ?? "").toLowerCase().includes(q) ||
            b.id.user.toLowerCase().includes(q),
        )
      : list;
  });

  return (
    <Page>
      <SettingsSection
        id="bans"
        title={<Trans>Bans</Trans>}
        description={<Trans>People banned from this server can't rejoin until you lift the ban.</Trans>}
      >
        <Toolbar>
          <SearchBox placeholder={t`Search by name, reason or ID`} value={search()} onInput={(e) => setSearch(e.currentTarget.value)} />
        </Toolbar>

        <SettingsCard>
          <Switch>
            <Match when={query.isLoading}>
              <div class="loading">
                <CircularProgress />
              </div>
            </Match>
            <Match when={!bans().length}>
              <EmptyNote
                icon="gavel"
                title={search() ? <Trans>No bans match</Trans> : <Trans>No bans</Trans>}
                text={search() ? undefined : <Trans>Nobody has been banned from this server.</Trans>}
              />
            </Match>
            <Match when={bans().length}>
              <For each={bans()}>
                {(item) => (
                  <ListItem
                    media={<Avatar src={item.user?.avatar?.previewUrl} fallback={item.user?.username} size={36} />}
                    title={
                      item.user ? `${item.user.username}#${item.user.discriminator}` : item.id.user
                    }
                    subtitle={item.reason || t`No reason given`}
                    actions={
                      <RowButton onClick={() => pardon(item)}>
                        <Trans>Revoke ban</Trans>
                      </RowButton>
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
  },
});
