import { For, Show, createMemo, createSignal, onCleanup } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import type { Server, ServerMember } from "stoat.js";
import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Avatar, CircularProgress } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { EmptyNote, IconAction, SearchBox } from "../_layout/Fields";
import { RowButton, SettingsCard } from "../_layout/Rows";
import { floating as attachFloating } from "@revolt/ui/directives";
import "./moderation.css";

const page = 40;

export function Moderation(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const [search, setSearch] = createSignal("");
  const [filter, setFilter] = createSignal("all");
  const [limit, setLimit] = createSignal(page);
  const [now, setNow] = createSignal(Date.now());
  const timer = setInterval(() => setNow(Date.now()), 15000);
  onCleanup(() => clearInterval(timer));
  const restricted = (m: ServerMember) => !!m.timeout && m.timeout.getTime() > now();
  const query = useQuery(() => ({
    queryKey: ["moderation", props.server.id, client().user?.id],
    queryFn: async () => {
      await props.server.syncMembers();
      return true;
    },
  }));
  const members = createMemo(() => client().serverMembers.filter(
    m => m.id.server === props.server.id && !!m.user,
  ));
  const matches = createMemo(() => {
    const term = search().trim().replace(/^@/, "").toLowerCase();
    return members().filter(m => {
      if (filter() === "bots" && !m.user?.bot) return false;
      if (filter() === "timeout" && !restricted(m)) return false;
      if (filter() === "none" && m.roles.length) return false;
      if (filter().startsWith("role:") && !m.roles.includes(filter().slice(5))) return false;
      return !term || [m.id.user, m.displayName, m.user?.username, m.user?.displayName]
        .some(value => value?.toLowerCase().includes(term)) ||
        m.roles.some(id => props.server.roles.get(id)?.name?.toLowerCase().includes(term));
    });
  });
  const choose = (key: string) => {
    setFilter(key);
    setLimit(page);
  };
  const date = createMemo(() => new Intl.DateTimeFormat(undefined, {dateStyle:"medium"}));
  const filters = () => [
    ["all", t`All`], ["bots", t`Bots`], ["none", t`No roles`], ["timeout", t`Timed out`],
  ];
  return (
    <div class="mod-roster">
      <div class="mr-head">
        <strong>{t`Members`} <span aria-live="polite">{matches().length}{matches().length !== members().length && " / " + members().length}</span></strong>
        <SearchBox type="search" value={search()} aria-label={t`Search members`}
          placeholder={t`Search by name, role or ID`}
          onInput={e => { setSearch(e.currentTarget.value); setLimit(page); }} />
      </div>
      <div class="mr-filter">
        <For each={filters()}>{([id, label]) =>
          <button type="button" aria-pressed={filter() === id} onClick={() => choose(id)}>{label}</button>}
        </For>
        <Show when={filter().startsWith("role:")}>
          <button type="button" aria-pressed="true" onClick={() => choose("all")}>
            {props.server.roles.get(filter().slice(5))?.name} <Symbol size={14}>close</Symbol>
          </button>
        </Show>
      </div>
      <SettingsCard>
        <Show when={!query.isLoading} fallback={<div class="mr-state"><CircularProgress /></div>}>
          <Show when={!query.isError} fallback={
            <EmptyNote icon="cloud_off" title={t`Could not load members`}
              text={<RowButton onClick={() => query.refetch()}>{t`Retry`}</RowButton>} />
          }>
            <For each={matches().slice(0, limit())} fallback={<EmptyNote icon="group" title={t`Nobody matches that search.`} />}>
              {m => {
                const roles = createMemo(() => m.orderedRoles.filter(r => r.name).reverse());
                const owner = () => m.id.user === props.server.ownerId;
                const manage = () => !owner() && !m.user?.self && props.server.member && m.inferiorTo(props.server.member!);
                const timeoutLabel = () => restricted(m) ? t`Remove timeout` : t`Time out`;
                return (
                  <article>
                    <button class="mr-user" type="button" onClick={() => m.user && openModal({type:"user_profile", user:m.user})}>
                      <Avatar size={40} src={m.avatarURL} fallback={m.displayName} />
                      <span>
                        <strong>{m.displayName}</strong>
                        <small>@{m.user?.username}</small>
                      </span>
                    </button>
                    <div class="mr-meta">
                      <div class="mr-roles">
                        <Show when={owner()}><b class="mr-owner"><Symbol size={14}>star</Symbol>{t`Server owner`}</b></Show>
                        <Show when={m.user?.bot}><b>{t`Bot`}</b></Show>
                        <Show when={restricted(m)}><b class="mr-time" title={m.timeout?.toLocaleString()}>{t`Timed out`}</b></Show>
                        <For each={roles()} fallback={<Show when={!owner()}><small>{t`No roles`}</small></Show>}>
                          {role => <button type="button" title={role.name}
                            aria-pressed={filter() === "role:"+role.id}
                            onClick={() => choose(filter() === "role:"+role.id ? "all" : "role:"+role.id)}>
                            <i style={{ background: role.colour || "var(--md-sys-color-primary)" }} />
                            <span>{role.name}</span>
                          </button>}
                        </For>
                      </div>
                      <Show when={Number.isFinite(m.joinedAt?.getTime())}>
                        <small>{t`Joined`} · {date().format(m.joinedAt)}</small>
                      </Show>
                    </div>
                    <Show when={manage()}>
                      <div class="mr-actions" role="group" aria-label={m.displayName}>
                        <Show when={props.server.havePermission("TimeoutMembers")}>
                          <IconAction aria-label={timeoutLabel()} data-tooltip-layer="9999"
                            ref={(el: HTMLElement) => attachFloating(el, () => ({ tooltip: { placement: "top", content: timeoutLabel() } }))}
                            onClick={() => openModal({type:"timeout_member", member:m})}>
                            <Symbol size={19}>timer</Symbol>
                          </IconAction>
                        </Show>
                        <Show when={props.server.havePermission("KickMembers")}>
                          <IconAction aria-label={t`Kick`} data-tooltip-layer="9999"
                            ref={(el: HTMLElement) => attachFloating(el, () => ({ tooltip: { placement: "top", content: t`Kick` } }))}
                            onClick={() => openModal({type:"kick_member", member:m})}>
                            <Symbol size={19}>person_remove</Symbol>
                          </IconAction>
                        </Show>
                        <Show when={props.server.havePermission("BanMembers")}>
                          <IconAction data-danger="" aria-label={t`Ban`} data-tooltip-layer="9999"
                            ref={(el: HTMLElement) => attachFloating(el, () => ({ tooltip: { placement: "top", content: t`Ban` } }))}
                            onClick={() => openModal({type:"ban_member", member:m})}>
                            <Symbol size={19}>block</Symbol>
                          </IconAction>
                        </Show>
                      </div>
                    </Show>
                  </article>
                );
              }}
            </For>
          </Show>
        </Show>
      </SettingsCard>
      <Show when={matches().length > limit()}>
        <RowButton onClick={() => setLimit(n => n + page)}>{t`Show more`}</RowButton>
      </Show>
    </div>
  );
}
