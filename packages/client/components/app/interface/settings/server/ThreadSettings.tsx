import { useQueryClient } from "@tanstack/solid-query";
import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { type ThreadPerms, type ThreadRoleSettings, saveThreadSettings, threadSettings } from "@revolt/common/lib/threads";
import { useState } from "@revolt/state";

import { ServerSettingsProps } from "../ServerSettings";
import { SaveBar } from "../SaveBar";
import { Callout, SettingsCard, SettingsRow, Toggle } from "../_layout/Rows";
import { Muted } from "./ServerTagSettings";

const KEYS: (keyof ThreadPerms)[] = ["create", "private", "manage"];

/**
 * Threads: who may start threads, start private ones and manage them, per role
 */
export function ThreadSettings(props: ServerSettingsProps) {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;

  const [loadError, setLoadError] = createSignal("");
  const cache = useQueryClient();
  const [saved, { mutate, refetch }] = createResource(
    () => token() && { token: token(), server: props.server.id },
    async (source) => {
      if (!source) return null;
      setLoadError("");
      try {
        return await threadSettings(source.token, source.server);
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Could not load thread settings.");
        return null;
      }
    },
  );
  const [draft, setDraft] = createSignal<ThreadRoleSettings>();
  const current = () => draft() ?? saved() ?? {};
  const dirty = () => !!draft() && JSON.stringify(draft()) !== JSON.stringify(saved());
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  const label = (k: keyof ThreadPerms) =>
    k === "create" ? t`Create threads` : k === "private" ? t`Create private threads` : t`Manage threads`;

  const set = (role: string, k: keyof ThreadPerms, v: boolean) => {
    const cur = current();
    const was = cur[role] ?? { create: false, private: false, manage: false };
    setDraft({ ...cur, [role]: { ...was, [k]: v } });
  };

  async function save() {
    setBusy(true);
    setError();
    try {
      await saveThreadSettings(token(), props.server.id, draft()!);
      void cache.invalidateQueries({queryKey:["thread-permissions",props.server.id]});
      mutate(draft());
      setDraft();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const roles = () => [
    { id: "default", name: t`Everyone`, colour: null as string | null | undefined },
    ...props.server.orderedRoles.map((r) => ({ id: r.id, name: r.name, colour: r.colour })),
  ];

  return (
    <Show when={saved() !== undefined} fallback={<Muted><Trans>Loading…</Trans></Muted>}>
      <Show when={saved()} fallback={<Muted>
        <span role="alert">{loadError() || "Could not load thread settings."}</span>{" "}
        <button type="button" onClick={() => refetch()}>Retry</button>
      </Muted>}>
        <Wrap>
          <Callout>
            <Trans>
              Pick what each role may do with threads. Someone with several roles gets everything any of them allows.
              The owner and anyone with Manage Server can always do all of it.
            </Trans>
          </Callout>

          <SettingsCard>
            <SettingsRow
              icon="forum"
              tone="purple"
              title={label("create")}
              description={<Trans>Start threads that everyone who can see the channel can read.</Trans>}
            />
            <SettingsRow
              icon="lock"
              tone="purple"
              title={label("private")}
              description={<Trans>Start threads only invited people and moderators can see.</Trans>}
            />
            <SettingsRow
              icon="shield_person"
              tone="purple"
              title={label("manage")}
              description={
                <Trans>Rename, close, lock and delete any thread, remove people from threads and join private ones.</Trans>
              }
            />
          </SettingsCard>

          <Table>
            <div class="row head">
              <span class="role">
                <Trans>Role</Trans>
              </span>
              <For each={KEYS}>{(k) => <span class="col">{label(k)}</span>}</For>
            </div>
            <For each={roles()}>
              {(r) => (
                <div class="row">
                  <span class="role">
                    <i style={{ background: r.colour && !r.colour.includes("gradient") ? r.colour : "var(--md-sys-color-outline)" }} />
                    {r.name}
                  </span>
                  <For each={KEYS}>
                    {(k) => (
                      <span class="col">
                        <Toggle
                          checked={!!current()[r.id]?.[k]}
                          onChange={(v) => set(r.id, k, v)}
                          label={`${r.name}: ${label(k)}`}
                        />
                      </span>
                    )}
                  </For>
                </div>
              )}
            </For>
          </Table>

          <Show when={dirty() || error()}>
            <SaveBar>
              <span>
                <Show when={error()} fallback={<Trans>Careful, you have unsaved changes!</Trans>}>
                  <span class="err">{error()}</span>
                </Show>
              </span>
              <button
                class="reset"
                onClick={() => {
                  setDraft();
                  setError();
                }}
              >
                <Trans>Reset</Trans>
              </button>
              <button class="save" disabled={busy() || !dirty()} onClick={save}>
                <Trans>Save changes</Trans>
              </button>
            </SaveBar>
          </Show>
        </Wrap>
      </Show>
    </Show>
  );
}

const Wrap = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px", paddingBottom: "80px" },
});

const Table = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    "& .row": {
      display: "grid",
      gridTemplateColumns: "minmax(140px, 1.4fr) repeat(3, minmax(90px, 1fr))",
      alignItems: "center",
      gap: "8px",
      minHeight: "52px",
      padding: "6px 16px",
    },
    "& .row + .row": { borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)" },
    "& .row.head": {
      minHeight: "42px",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .role": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "14px",
      fontWeight: 600,
      "& i": { flexShrink: 0, width: "10px", height: "10px", borderRadius: "50%" },
    },
    "& .col": { display: "flex", justifyContent: "center", textAlign: "center" },
  },
});
