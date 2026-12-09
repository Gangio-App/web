import { For, Show } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import { User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";

import { Avatar } from "../../design";
import { dismissFloatingElements } from "../../floating";

import { Symbol } from "../../utils/Symbol";

export function ProfileMutuals(props: { user: User }) {
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();

  const query = useQuery(() => ({
    queryKey: ["mutual", props.user.id],
    queryFn: async () => {
      if (props.user.self || props.user.bot) {
        return {
          users: [],
          groups: [],
        };
      }

      const clnt = client();
      if (!clnt || !clnt.users) return { users: [], groups: [] };
      const { users, servers } = await props.user.fetchMutual();

      return {
        users: users
          .map((userId) => clnt.users.get(userId)!)
          .filter((user) => user),
        groups: [
          ...servers
            .map((serverId) => clnt.servers.get(serverId)!)
            .filter((server) => server),
          ...clnt.channels.filter(
            (channel) =>
              channel.type === "Group" &&
              channel.recipientIds.has(props.user.id),
          ),
        ],
      };
    },
  }));

  /**
   * Open friends modal
   */
  function openFriends() {
    openModal({
      type: "user_profile_mutual_friends",
      users: query.data!.users,
    });

    dismissFloatingElements();
  }

  /**
   * Open groups modal
   */
  function openGroups() {
    openModal({
      type: "user_profile_mutual_groups",
      groups: query.data!.groups,
    });

    dismissFloatingElements();
  }

  return (
    <>
      <Show when={query.data?.users.length}>
        <MutualRow onClick={openFriends}>
          <span class="stack">
            <For each={query.data?.users.slice(0, 4)}>
              {(user) => <Avatar src={user?.animatedAvatarURL} fallback={user?.displayName} size={24} />}
            </For>
          </span>
          <span class="label">
            {t`Mutual friends`} · {query.data?.users.length}
          </span>
          <Symbol size={18}>chevron_right</Symbol>
        </MutualRow>
      </Show>
      <Show when={query.data?.groups.length}>
        <MutualRow onClick={openGroups}>
          <span class="stack">
            <For each={query.data?.groups.slice(0, 4)}>
              {(group) => <Avatar src={group.animatedIconURL} fallback={group.name} size={24} shape="rounded-square" />}
            </For>
          </span>
          <span class="label">
            {t`Mutual servers`} · {query.data?.groups.length}
          </span>
          <Symbol size={18}>chevron_right</Symbol>
        </MutualRow>
      </Show>
    </>
  );
}

const MutualRow = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    width: "100%",
    padding: "10px 12px",
    border: "none",
    borderRadius: "14px",
    cursor: "pointer",
    font: "inherit",
    textAlign: "start",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    transition: "background 0.15s",
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    "& .stack": { display: "flex", flexShrink: 0 },
    "& .stack > *": { borderRadius: "50%", boxShadow: "0 0 0 2px var(--md-sys-color-surface-container)" },
    "& .stack > * + *": { marginLeft: "-8px" },
    "& .label": { flex: 1, minWidth: 0, fontSize: "13px", fontWeight: 600 },
  },
});

