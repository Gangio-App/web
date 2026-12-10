import { Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useMutation } from "@tanstack/solid-query";
import { Server } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import { ColouredText, Draggable } from "@revolt/ui";
import { createDragHandle } from "@revolt/ui/components/utils/Draggable";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useSettingsNavigation } from "../../Settings";
import { ListItem, PrimaryButton, SearchBox, Toolbar } from "../../_layout/Fields";
import { SettingsCard, SettingsRow } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

/**
 * All roles: @everyone, create, drag to reorder
 */
export function ServerRoleOverview(props: { context: Server }) {
  const { t } = useLingui();
  const { navigate } = useSettingsNavigation();
  const { openModal, showError } = useModals();
  const [search, setSearch] = createSignal("");

  const change = useMutation(() => ({
    mutationFn: (order: string[]) => props.context.setRoleOrdering(order),
    onError: showError,
  }));

  function createRole() {
    openModal({
      type: "create_role",
      server: props.context,
      callback(roleId) {
        navigate(`roles/${roleId}`);
      },
    });
  }

  const roles = () => {
    const q = search().trim().toLowerCase();
    return q
      ? props.context.orderedRoles.filter((r) => r.name.toLowerCase().includes(q))
      : props.context.orderedRoles;
  };

  return (
    <Page>
      <SettingsSection
        id="default"
        title={<Trans>Default permissions</Trans>}
        description={<Trans>What everyone in the server can do before any role is added.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="groups"
            title="@everyone"
            description={<Trans>Applies to all members. Mention Everyone lets someone ping them all.</Trans>}
            chevron
            onClick={() => navigate("roles/default")}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="roles"
        title={<Trans>Roles</Trans>}
        description={
          <Trans>Use roles to group members and give them permissions. Drag to change the order: higher roles win.</Trans>
        }
      >
        <Toolbar>
          <SearchBox placeholder={t`Search roles`} value={search()} onInput={(e) => setSearch(e.currentTarget.value)} />
          <PrimaryButton onClick={createRole}>
            <Symbol size={18}>add</Symbol>
            <Trans>Create role</Trans>
          </PrimaryButton>
        </Toolbar>

        <Show when={change.isPending}>
          <small class="saving">
            <Trans>Saving the new order…</Trans>
          </small>
        </Show>

        <SettingsCard>
          <Show
            when={roles().length}
            fallback={
              <div class="none">
                {search() ? <Trans>No roles match your search.</Trans> : <Trans>No roles yet. Create one to get started.</Trans>}
              </div>
            }
          >
            <Draggable dragHandles items={roles()} onChange={(order) => !search() && change.mutate(order)}>
              {(entry) => (
                <ListItem
                  lead={
                    <span
                      class="grip"
                      data-off={search() ? "" : undefined}
                      {...createDragHandle(entry.dragDisabled, entry.setDragDisabled)}
                    >
                      <Symbol size={20}>drag_indicator</Symbol>
                    </span>
                  }
                  media={
                    <span
                      class="dot"
                      style={{ background: entry.item.colour ?? "var(--md-sys-color-outline-variant)" }}
                    />
                  }
                  title={<ColouredText colour={entry.item.colour ?? undefined}>{entry.item.name}</ColouredText>}
                  subtitle={entry.item.hoist ? t`Shown separately in the member list` : undefined}
                  actions={<Symbol size={20}>chevron_right</Symbol>}
                  onClick={() => navigate(`roles/${entry.item.id}`)}
                />
              )}
            </Draggable>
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
    "& .grip": { display: "grid", placeItems: "center", cursor: "grab", color: "var(--md-sys-color-outline)" },
    "& .grip[data-off]": { opacity: 0.3, pointerEvents: "none" },
    "& .dot": {
      width: "22px",
      height: "22px",
      borderRadius: "50%",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.12)",
    },
    "& .saving": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .none": { padding: "24px", textAlign: "center", fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});
