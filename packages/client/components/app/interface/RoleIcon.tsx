import { Show, createMemo } from "solid-js";

import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { roleIconsFor, type RoleIconData } from "@revolt/common/lib/gangio";

/**
 * Role icon next to a name: the highest-ranked role of the member that has one.
 * Falls back to nothing when the server has no icon for those roles.
 */
export function RoleIcon(props: {
  serverId?: string;
  roleIds?: string[];
  /** Show one exact role's icon (role mentions, role list) */
  roleId?: string;
  size?: number;
}) {
  const client = useClient();
  const size = () => props.size ?? 18;

  const icon = createMemo<RoleIconData | undefined>(() => {
    const serverId = props.serverId;
    if (!serverId) return;
    const map = roleIconsFor(serverId);
    if (!map) return;
    if (props.roleId) return map[props.roleId];
    const ids = props.roleIds ?? [];
    if (!ids.length) return;
    const server = client().servers.get(serverId);
    if (server) {
      for (const role of server.orderedRoles) {
        if (ids.includes(role.id) && map[role.id]) return map[role.id];
      }
    }
    for (const id of ids) if (map[id]) return map[id];
  });

  const emojiUrl = (id: string) => {
    const server = props.serverId ? client().servers.get(props.serverId) : undefined;
    const list = (server?.emojis ?? []) as unknown as Array<{ id: string; url?: string }> & {
      get?: (id: string) => { url?: string } | undefined;
    };
    const emoji = typeof list.get === "function" ? list.get(id) : list.find((e) => e.id === id);
    return emoji?.url ?? `/autumn/emojis/${id}`;
  };

  return (
    <Show when={icon()}>
      {(data) => (
        <Wrap aria-hidden="true" style={{ width: `${size()}px`, height: `${size()}px` }}>
          <Show
            when={data().type !== "unicode"}
            fallback={
              <span class="glyph" style={{ "font-size": `${Math.round(size() * 0.92)}px` }}>
                {(data() as { unicode: string }).unicode}
              </span>
            }
          >
            <img
              src={
                data().type === "emoji"
                  ? emojiUrl((data() as { emoji: string }).emoji)
                  : (data() as { url: string }).url
              }
              alt=""
              draggable={false}
            />
          </Show>
        </Wrap>
      )}
    </Show>
  );
}

/**
 * Role icon for a user in any server where they have a role with an icon
 */
export function UserRoleIcon(props: { userId?: string; size?: number }) {
  const client = useClient();
  const hit = createMemo(() => {
    const userId = props.userId;
    if (!userId) return;
    const members = client().serverMembers?.filter((m) => m.id.user === userId) ?? [];
    for (const member of members) {
      const serverId = member.id.server;
      const map = roleIconsFor(serverId);
      if (!map) continue;
      const server = client().servers.get(serverId);
      const roles = member.roles ?? [];
      if (server) {
        for (const role of server.orderedRoles) {
          if (roles.includes(role.id) && map[role.id]) return { serverId, roleIds: roles };
        }
      }
      if (roles.some((id) => map[id])) return { serverId, roleIds: roles };
    }
  });
  return (
    <Show when={hit()}>
      {(h) => <RoleIcon serverId={h().serverId} roleIds={h().roleIds} size={props.size ?? 18} />}
    </Show>
  );
}

const Wrap = styled("span", {
  base: {
    display: "inline-grid",
    placeItems: "center",
    flexShrink: 0,
    verticalAlign: "middle",
    lineHeight: 1,
    "& img": { width: "100%", height: "100%", objectFit: "contain", borderRadius: "50%" },
    "& .glyph": { lineHeight: 1 },
  },
});
