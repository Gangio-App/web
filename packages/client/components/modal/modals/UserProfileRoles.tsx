import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";

/** What we need of a role */
type ServerRole = { id: string; name: string; colour?: string | null; rank?: number };

/**
 * A member's roles: tick them on and off when you can assign roles, otherwise just a list
 */
export function UserProfileRolesModal(
  props: DialogProps & Modals & { type: "user_profile_roles" },
) {
  const { t } = useLingui();
  const [query, setQuery] = createSignal("");
  const [busy, setBusy] = createSignal<string>();

  const editMode = () =>
    props.member.server?.owner?.self ||
    (props.member.server?.havePermission("AssignRoles") &&
      props.member.inferiorTo(props.member.server.member!));

  /** our own top rank: roles ranked above it (lower number) are out of reach */
  const myRank = () => props.member.server?.member?.orderedRoles.toReversed()[0]?.rank ?? 0;
  const locked = (role: ServerRole) => !props.member.server?.owner?.self && (role.rank ?? 0) < myRank();

  const roles = createMemo(() => {
    const q = query().trim().toLowerCase();
    const list = (editMode() ? (props.member.server?.orderedRoles ?? []) : props.member.orderedRoles.toReversed()) as ServerRole[];
    return list.filter((r) => !q || r.name.toLowerCase().includes(q));
  });
  const count = () => props.member.roles.length;

  async function toggle(role: ServerRole) {
    if (locked(role) || busy()) return;
    setBusy(role.id);
    const has = props.member.roles.includes(role.id);
    try {
      await props.member.edit({
        roles: [...props.member.roles.filter((id) => id !== role.id), ...(has ? [] : [role.id])].filter((id) =>
          props.member.server ? props.member.server.roles.has(id) : true,
        ),
      });
    } finally {
      setBusy();
    }
  }

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={440}>
      <Wrap>
        <header>
          <Show when={props.member.animatedAvatarURL}>
            <img class="av" src={props.member.animatedAvatarURL} alt="" />
          </Show>
          <div class="who">
            <strong>
              <Show when={editMode()} fallback={<Trans>{props.member.displayName}'s roles</Trans>}>
                <Trans>Edit {props.member.displayName}'s roles</Trans>
              </Show>
            </strong>
            <span>{count() === 1 ? t`1 role` : t`${count()} roles`}</span>
          </div>
          <button class="close" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={20}>close</Symbol>
          </button>
        </header>

        <Show when={(props.member.server?.orderedRoles.length ?? 0) > 6}>
          <label class="search">
            <Symbol size={18}>search</Symbol>
            <input placeholder={t`Search roles`} value={query()} onInput={(e) => setQuery(e.currentTarget.value)} />
          </label>
        </Show>

        <div class="list">
          <Show
            when={roles().length}
            fallback={
              <span class="empty">
                <Show when={query()} fallback={<Trans>No roles yet.</Trans>}>
                  <Trans>No roles match that.</Trans>
                </Show>
              </span>
            }
          >
            <For each={roles()}>
              {(role) => {
                const on = () => props.member.roles.includes(role.id);
                return (
                  <button
                    class="role"
                    data-on={on() ? "" : undefined}
                    data-edit={editMode() ? "" : undefined}
                    disabled={!editMode() || locked(role) || busy() === role.id}
                    style={{ "--rc": role.colour ?? "var(--md-sys-color-outline)" }}
                    onClick={() => editMode() && toggle(role)}
                  >
                    <span class="dot" />
                    <span class="name">{role.name}</span>
                    <Show when={editMode()}>
                      <Show
                        when={!locked(role)}
                        fallback={
                          <span
                            class="lock"
                            use:floating={{ tooltip: { placement: "left", content: t`This role is above yours` } }}
                          >
                            <Symbol size={16}>lock</Symbol>
                          </span>
                        }
                      >
                        <span class="check">
                          <Symbol size={15}>check</Symbol>
                        </span>
                      </Show>
                    </Show>
                  </button>
                );
              }}
            </For>
          </Show>
        </div>
      </Wrap>
    </Dialog>
  );
}

const Wrap = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    width: "min(440px, 92vw)",
    maxHeight: "min(680px, 86vh)",
    color: "var(--md-sys-color-on-surface)",
    "& header": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "18px 18px 14px",
    },
    "& .av": { width: "40px", height: "40px", borderRadius: "50%", objectFit: "cover", flex: "none" },
    "& .who": { display: "flex", flexDirection: "column", gap: "1px", flex: 1, minWidth: 0 },
    "& .who strong": { fontSize: "17px", fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .who span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .close": {
      display: "grid",
      placeItems: "center",
      flex: "none",
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "none",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .search": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      height: "42px",
      margin: "0 18px 10px",
      padding: "0 12px",
      borderRadius: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      "& input": { flex: 1, minWidth: 0, border: "none", outline: "none", font: "inherit", fontSize: "14.5px", color: "var(--md-sys-color-on-surface)", background: "none" },
      "&:focus-within": { boxShadow: "inset 0 0 0 1.5px #7C5CFF" },
    },
    "& .list": {
      display: "flex",
      flexDirection: "column",
      gap: "4px",
      minHeight: 0,
      overflowY: "auto",
      padding: "4px 12px 16px",
      borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
      paddingTop: "10px",
    },
    "& .empty": { padding: "24px", textAlign: "center", fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .role": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      height: "44px",
      padding: "0 12px",
      border: "none",
      borderRadius: "12px",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "none",
      transition: "background 0.12s",
    },
    "& .role[data-edit]:not(:disabled)": { cursor: "pointer" },
    "& .role[data-edit]:not(:disabled):hover": { background: "var(--md-sys-color-surface-container-high)" },
    "& .role[data-on][data-edit]": { background: "color-mix(in srgb, var(--rc) 10%, transparent)" },
    "& .role[data-edit]:disabled": { cursor: "default" },
    "& .role[data-edit]:disabled .name": { color: "var(--md-sys-color-on-surface-variant)" },
    "& .dot": { flex: "none", width: "12px", height: "12px", borderRadius: "50%", background: "var(--rc)" },
    "& .name": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "14.5px", fontWeight: 600 },
    "& .check": {
      display: "grid",
      placeItems: "center",
      flex: "none",
      width: "22px",
      height: "22px",
      borderRadius: "7px",
      color: "transparent",
      boxShadow: "inset 0 0 0 1.5px color-mix(in srgb, var(--md-sys-color-on-surface) 28%, transparent)",
      transition: "background 0.15s, color 0.15s, transform 0.15s",
    },
    "& .role[data-on] .check": { color: "#fff", background: "#7C5CFF", boxShadow: "none", transform: "scale(1.05)" },
    "& .lock": { display: "grid", placeItems: "center", color: "var(--md-sys-color-outline)" },
  },
});
