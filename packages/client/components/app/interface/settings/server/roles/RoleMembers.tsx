import { For, Show, createMemo, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Server, ServerMember } from "stoat.js";
import { css } from "styled-system/css";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Avatar, CircularProgress } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EmptyNote, IconAction, ListItem, PrimaryButton, SearchBox, Toolbar } from "../../_layout/Fields";
import { SettingsCard } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

const PAGE = 50;

/** Everyone with a role, and a way to give it to more people or take it away */
export function RoleMembers(props: { context: Server; roleId: string }) {
  const { t } = useLingui();
  const client = useClient();
  const { openModal, showError } = useModals();
  const [adding, setAdding] = createSignal(false);
  const [search, setSearch] = createSignal("");
  const [shown, setShown] = createSignal(PAGE);
  const [busy, setBusy] = createSignal<string>();

  const [loaded] = createResource(
    () => props.context.id,
    async () => {
      await props.context.syncMembers();
      return true;
    },
  );

  const everyone = createMemo(() =>
    client()
      .serverMembers.filter((member) => member.id.server === props.context.id)
      .filter((member) => member.user && !/^Deleted User/.test(member.user.username))
      .sort((a, b) => (a.displayName ?? "").localeCompare(b.displayName ?? "")),
  );
  const holders = createMemo(() => everyone().filter((member) => member.roles.includes(props.roleId)));
  const list = createMemo(() => {
    const q = search().trim().toLowerCase();
    const from = adding() ? everyone().filter((member) => !member.roles.includes(props.roleId)) : holders();
    if (!q) return from;
    return from.filter((member) =>
      [member.nickname, member.user?.displayName, member.user?.username].some((name) => name?.toLowerCase().includes(q)),
    );
  });

  const owner = () => !!props.context.owner?.self;
  const mine = () => props.context.member;
  /** Roles at or above our own top role are out of reach */
  const canGive = () =>
    owner() ||
    (props.context.havePermission("AssignRoles") &&
      (props.context.roles.get(props.roleId)?.rank ?? 0) > (mine()?.ranking ?? Infinity));
  const canChange = (member: ServerMember) => owner() || (canGive() && !!mine() && member.inferiorTo(mine()!));

  async function toggle(member: ServerMember) {
    if (busy()) return;
    setBusy(member.id.user);
    const rest = member.roles.filter((id) => id !== props.roleId && props.context.roles.has(id));
    try {
      await member.edit({ roles: member.roles.includes(props.roleId) ? rest : [...rest, props.roleId] });
    } catch (error) {
      showError(error);
    } finally {
      setBusy();
    }
  }

  function flip() {
    setAdding((on) => !on);
    setSearch("");
    setShown(PAGE);
  }

  return (
    <SettingsSection
      id="members"
      title={
        <>
          <Show when={adding()} fallback={<Trans>Members</Trans>}>
            <Trans>Add people</Trans>
          </Show>{" "}
          <Show when={loaded() && !adding()}>
            <span class={count}>{holders().length.toLocaleString()}</span>
          </Show>
        </>
      }
    >
      <Toolbar>
        <SearchBox
          placeholder={t`Search members`}
          value={search()}
          onInput={(e) => {
            setSearch(e.currentTarget.value);
            setShown(PAGE);
          }}
        />
        <Show when={canGive()}>
          <PrimaryButton onClick={flip}>
            <Symbol size={18}>{adding() ? "check" : "person_add"}</Symbol>
            <Show when={adding()} fallback={<Trans>Add people</Trans>}>
              <Trans>Done</Trans>
            </Show>
          </PrimaryButton>
        </Show>
      </Toolbar>

      <SettingsCard>
        <Show
          when={!loaded.loading}
          fallback={
            <div class={waiting}>
              <CircularProgress />
            </div>
          }
        >
          <For
            each={list().slice(0, shown())}
            fallback={
              <EmptyNote
                icon="group"
                title={search() || adding() ? t`Nobody matches that search.` : t`Nobody has this role yet.`}
              />
            }
          >
            {(member) => (
              <ListItem
                media={<Avatar src={member.avatarURL} fallback={member.displayName} size={36} />}
                title={member.displayName}
                subtitle={`@${member.user?.username}`}
                onClick={() => member.user && openModal({ type: "user_profile", user: member.user })}
                actions={
                  <Show when={canChange(member)}>
                    <IconAction
                      data-danger={adding() ? undefined : ""}
                      disabled={busy() === member.id.user}
                      aria-label={adding() ? t`Add` : t`Remove`}
                      use:floating={{ tooltip: { placement: "left", content: adding() ? t`Add` : t`Remove` } }}
                      onClick={() => toggle(member)}
                    >
                      <Symbol size={20}>{adding() ? "add" : "close"}</Symbol>
                    </IconAction>
                  </Show>
                }
              />
            )}
          </For>
        </Show>
      </SettingsCard>

      <Show when={list().length > shown()}>
        <PrimaryButton onClick={() => setShown((n) => n + PAGE)}>
          <Trans>Load more</Trans>
        </PrimaryButton>
      </Show>
    </SettingsSection>
  );
}

const count = css({ fontFamily: "var(--fonts-monospace, monospace)", color: "var(--md-sys-color-on-surface-variant)" });
const waiting = css({ display: "grid", placeItems: "center", padding: "32px" });
