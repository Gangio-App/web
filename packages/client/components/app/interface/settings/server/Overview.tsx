import { createFormControl, createFormGroup } from "solid-forms";
import { For, Show, createEffect, createSignal, on, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { API } from "stoat.js";

import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import {
  AFK_MINUTES,
  afkSettings,
  boostFor,
  boostStatus,
  serverBoostLevel,
  setAfkSettings,
  setBoostAnnounce,
} from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { useModals } from "@revolt/modal";
import { CircularProgress, Form2 } from "@revolt/ui";
import { styled } from "styled-system/jsx";

import { SaveBar } from "../SaveBar";
import { Dropdown } from "../_layout/Dropdown";
import { TextArea, TextInput } from "../_layout/Fields";
import { SettingsCard, SettingsRow, Toggle } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

import { ServerSettingsProps } from "../ServerSettings";

/**
 * Server overview
 */
export default function ServerOverview(props: ServerSettingsProps) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();
  const state = useState();

  const canEditDiscoverable = () =>
    client().user?.id === props.server.ownerId;
  const canManageServer = () =>
    client().user?.id === props.server.ownerId ||
    props.server.havePermission("ManageServer");
  const canManageCustomisation = () =>
    client().user?.id === props.server.ownerId ||
    props.server.havePermission("ManageCustomisation");

  /* eslint-disable solid/reactivity */
  const editGroup = createFormGroup({
    name: createFormControl(props.server.name),
    description: createFormControl(props.server.description || ""),
    discoverable: createFormControl(props.server.discoverable ?? false),
    icon: createFormControl<string | File[] | null>(
      props.server.animatedIconURL,
    ),
    banner: createFormControl<string | File[] | null>(props.server.bannerURL),
    sys_user_joined: createFormControl(
      props.server.systemMessages?.user_joined ?? "none",
    ),
    sys_user_left: createFormControl(
      props.server.systemMessages?.user_left ?? "none",
    ),
    sys_user_kicked: createFormControl(
      props.server.systemMessages?.user_kicked ?? "none",
    ),
    sys_user_banned: createFormControl(
      props.server.systemMessages?.user_banned ?? "none",
    ),
  });

  /* eslint-enable solid/reactivity */

  // update fields (if they are not dirty) ourselves:
  createEffect(
    on(
      () => props.server.name,
      (name) =>
        !editGroup.controls.name.isDirty &&
        editGroup.controls.name.setValue(name),
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.server.description,
      (description) =>
        description &&
        !editGroup.controls.description.isDirty &&
        editGroup.controls.description.setValue(description),
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.server.discoverable,
      (discoverable) =>
        !editGroup.controls.discoverable.isDirty &&
        editGroup.controls.discoverable.setValue(discoverable ?? false),
      { defer: true },
    ),
  );

  createEffect(
    on(canEditDiscoverable, (canEdit) =>
      editGroup.controls.discoverable.markDisabled(!canEdit),
    ),
  );

  createEffect(
    on(
      canManageServer,
      (canEdit) => {
        editGroup.controls.name.markDisabled(!canEdit);
        editGroup.controls.description.markDisabled(!canEdit);
        editGroup.controls.sys_user_joined.markDisabled(!canEdit);
        editGroup.controls.sys_user_left.markDisabled(!canEdit);
        editGroup.controls.sys_user_kicked.markDisabled(!canEdit);
        editGroup.controls.sys_user_banned.markDisabled(!canEdit);
      },
      { defer: true },
    ),
  );

  createEffect(
    on(
      canManageCustomisation,
      (canEdit) => {
        editGroup.controls.icon.markDisabled(!canEdit);
        editGroup.controls.banner.markDisabled(!canEdit);
      },
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.server.animatedIconURL,
      (icon) =>
        !editGroup.controls.icon.isDirty &&
        editGroup.controls.icon.setValue(icon ?? null),
      { defer: true },
    ),
  );

  createEffect(
    on(
      () => props.server.bannerURL,
      (banner) =>
        !editGroup.controls.banner.isDirty &&
        editGroup.controls.banner.setValue(banner ?? null),
      { defer: true },
    ),
  );

  function onReset() {
    editGroup.controls.name.setValue(props.server.name);
    editGroup.controls.description.setValue(props.server.description || "");
    editGroup.controls.discoverable.setValue(props.server.discoverable ?? false);
    editGroup.controls.icon.setValue(props.server.animatedIconURL ?? null);
    editGroup.controls.banner.setValue(props.server.bannerURL ?? null);
    editGroup.controls.sys_user_joined.setValue(
      props.server.systemMessages?.user_joined ?? "none",
    );
    editGroup.controls.sys_user_left.setValue(
      props.server.systemMessages?.user_left ?? "none",
    );
    editGroup.controls.sys_user_kicked.setValue(
      props.server.systemMessages?.user_kicked ?? "none",
    );
    editGroup.controls.sys_user_banned.setValue(
      props.server.systemMessages?.user_banned ?? "none",
    );
    for (const control of Object.values(editGroup.controls)) control.markDirty(false);
  }

  async function onSubmit() {
    const changes: API.DataEditServer = {
      remove: [],
      system_messages: {
        // empty object => remove every system_message channel
        ...(props.server.systemMessages ?? {}),
      },
    };

    if (editGroup.controls.name.isDirty) {
      changes.name = editGroup.controls.name.value.trim();
    }

    if (editGroup.controls.description.isDirty) {
      const description = editGroup.controls.description.value.trim();

      if (description) {
        changes.description = description;
      } else {
        changes.remove!.push("Description");
      }
    }

    if (editGroup.controls.discoverable.isDirty && canEditDiscoverable()) {
      changes.discoverable = editGroup.controls.discoverable.value;
    }

    if (editGroup.controls.icon.isDirty) {
      if (!editGroup.controls.icon.value) {
        changes.remove!.push("Icon");
      } else if (Array.isArray(editGroup.controls.icon.value)) {
        if (
          editGroup.controls.icon.value[0]?.type === "image/gif" &&
          !boostFor(props.server.id)
        ) {
          throw new Error(t`Animated server icons need a server boost`);
        }
        changes.icon = await client().uploadFile(
          "icons",
          editGroup.controls.icon.value[0],
          CONFIGURATION.DEFAULT_MEDIA_URL,
        );
      }
    }

    if (editGroup.controls.banner.isDirty) {
      if (!editGroup.controls.banner.value) {
        changes.remove!.push("Banner");
      } else if (Array.isArray(editGroup.controls.banner.value)) {
        if (
          editGroup.controls.banner.value[0]?.type === "image/gif" &&
          serverBoostLevel(props.server.id) < 3
        ) {
          throw new Error(t`Animated server banners unlock at boost Level 3`);
        }
        changes.banner = await client().uploadFile(
          "banners",
          editGroup.controls.banner.value[0],
          CONFIGURATION.DEFAULT_MEDIA_URL,
        );
      }
    }

    if (editGroup.controls.sys_user_joined.isDirty) {
      if (
        editGroup.controls.sys_user_joined.value == "none" &&
        changes.system_messages?.user_joined
      ) {
        delete changes.system_messages.user_joined;
      } else {
        changes.system_messages!.user_joined =
          editGroup.controls.sys_user_joined.value;
      }
    }

    if (editGroup.controls.sys_user_left.isDirty) {
      if (
        editGroup.controls.sys_user_left.value == "none" &&
        changes.system_messages?.user_left
      ) {
        delete changes.system_messages.user_left;
      } else {
        changes.system_messages!.user_left =
          editGroup.controls.sys_user_left.value;
      }
    }

    if (editGroup.controls.sys_user_kicked.isDirty) {
      if (
        editGroup.controls.sys_user_kicked.value == "none" &&
        changes.system_messages?.user_kicked
      ) {
        delete changes.system_messages.user_kicked;
      } else {
        changes.system_messages!.user_kicked =
          editGroup.controls.sys_user_kicked.value;
      }
    }

    if (editGroup.controls.sys_user_banned.isDirty) {
      if (
        editGroup.controls.sys_user_banned.value == "none" &&
        changes.system_messages?.user_banned
      ) {
        delete changes.system_messages.user_banned;
      } else {
        changes.system_messages!.user_banned =
          editGroup.controls.sys_user_banned.value;
      }
    }

    try {
      await props.server.edit(changes);
    } catch (err) {
      showError(err);
      throw err;
    }
  }

  const submit = Form2.useSubmitHandler(editGroup, onSubmit, onReset);

  // boost announcements live in the boost service, not in system_messages
  const [boostChannel, setBoostChannel] = createSignal<string | null | undefined>();
  const [boostSaved, setBoostSaved] = createSignal<string | null | undefined>();
  const [boostSaving, setBoostSaving] = createSignal(false);
  const boostDirty = () => boostChannel() !== undefined && boostChannel() !== boostSaved();
  onMount(() => {
    boostStatus(state.auth.getSession()?.token, props.server.id)
      .then((s) => {
        setBoostSaved(s.announce_channel ?? null);
        setBoostChannel(s.announce_channel ?? null);
      })
      .catch(() => {
        setBoostSaved(null);
        setBoostChannel(null);
      });
  });

  // AFK channel and idle time also live in the Gangio service
  const [afkChannel, setAfkChannel] = createSignal<string | null>(null);
  const [afkMinutes, setAfkMinutes] = createSignal(5);
  const [afkSaved, setAfkSaved] = createSignal<string>();
  const afkKey = () => `${afkChannel() ?? ""}:${afkMinutes()}`;
  const afkDirty = () => afkSaved() !== undefined && afkKey() !== afkSaved();
  onMount(() => {
    afkSettings(state.auth.getSession()?.token, props.server.id, true).then((a) => {
      setAfkChannel(a.channel);
      setAfkMinutes(a.minutes);
      setAfkSaved(`${a.channel ?? ""}:${a.minutes}`);
    });
  });

  async function saveAll(e: Event) {
    if (afkDirty()) {
      setBoostSaving(true);
      try {
        await setAfkSettings(state.auth.getSession()?.token, props.server.id, {
          channel: afkChannel(),
          minutes: afkMinutes(),
        });
        setAfkSaved(afkKey());
      } catch (err) {
        showError(err);
      } finally {
        setBoostSaving(false);
      }
    }
    if (boostDirty()) {
      setBoostSaving(true);
      try {
        await setBoostAnnounce(state.auth.getSession()?.token, props.server.id, boostChannel() ?? null);
        setBoostSaved(boostChannel());
      } catch (err) {
        showError(err);
      } finally {
        setBoostSaving(false);
      }
    }
    if (editGroup.isDirty) await submit(e as never);
  }

  const sysRows = () => [
    { control: editGroup.controls.sys_user_joined, icon: "login", title: t`Member joined` },
    { control: editGroup.controls.sys_user_left, icon: "logout", title: t`Member left` },
    { control: editGroup.controls.sys_user_kicked, icon: "person_remove", title: t`Member kicked` },
    { control: editGroup.controls.sys_user_banned, icon: "block", title: t`Member banned` },
  ];

  const textChannels = () => props.server.channels.filter((c) => c.type === "TextChannel");
  const voiceChannels = () => props.server.channels.filter((c) => c.isVoice);
  function minutesLabel(m: number) {
    switch (m) {
      case 1:
        return t`1 minute`;
      case 60:
        return t`1 hour`;
      default:
        return t`${m} minutes`;
    }
  }

  return (
    <Page>
      <SettingsSection
        id="profile"
        title={<Trans>Server profile</Trans>}
        description={<Trans>How your server looks in the server list, invites and Discover.</Trans>}
      >
        <SettingsCard>
          <div class="media">
            <div class="icon">
              <span class="cap">
                <Trans>Icon</Trans>
              </span>
              <Form2.FileInput control={editGroup.controls.icon} accept="image/*" imageJustify={false} />
            </div>
            <div class="banner">
              <span class="cap">
                <Trans>Banner</Trans>
                <Show when={serverBoostLevel(props.server.id) < 3}>
                  <small>
                    <Trans>Animated banners unlock at Level 3</Trans>
                  </small>
                </Show>
              </span>
              <Form2.FileInput
                control={editGroup.controls.banner}
                accept="image/*"
                imageAspect="232/100"
                imageRounded={false}
                imageJustify={false}
              />
            </div>
          </div>
          <div class="fields">
            <TextInput
              label={t`Server name`}
              maxLength={32}
              count={editGroup.controls.name.value.length}
              value={editGroup.controls.name.value}
              disabled={!canManageServer()}
              onInput={(e) => {
                editGroup.controls.name.setValue(e.currentTarget.value);
                editGroup.controls.name.markDirty(true);
              }}
            />
            <TextArea
              label={t`Description`}
              maxLength={1024}
              count={editGroup.controls.description.value.length}
              placeholder={t`This server is about...`}
              value={editGroup.controls.description.value}
              disabled={!canManageServer()}
              onInput={(e) => {
                editGroup.controls.description.setValue(e.currentTarget.value);
                editGroup.controls.description.markDirty(true);
              }}
            />
          </div>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="discover"
        title={<Trans>Discover</Trans>}
        description={<Trans>Let people find and join your server from Discover.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="explore"
            title={<Trans>Show in Discover</Trans>}
            description={
              canEditDiscoverable() ? (
                <Trans>Anyone can find this server and join it.</Trans>
              ) : (
                <Trans>Only the server owner can change this.</Trans>
              )
            }
            control={
              <Toggle
                checked={editGroup.controls.discoverable.value}
                disabled={!canEditDiscoverable()}
                onChange={(v) => {
                  editGroup.controls.discoverable.setValue(v);
                  editGroup.controls.discoverable.markDirty(true);
                }}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="system"
        title={<Trans>System messages</Trans>}
        description={<Trans>Pick where Gangio posts a note when members come and go.</Trans>}
      >
        <SettingsCard>
          <For each={sysRows()}>
            {(row) => (
              <SettingsRow
                icon={row.icon}
                title={row.title}
                control={
                  <Dropdown
                    width="220px"
                    label={row.title}
                    value={row.control.value}
                    disabled={!canManageServer()}
                    options={[
                      { value: "none", label: t`Don't post`, icon: "block" },
                      ...textChannels().map((c) => ({ value: c.id, label: c.name, icon: "tag" })),
                    ]}
                    onChange={(v) => {
                      row.control.setValue(v);
                      row.control.markDirty(true);
                    }}
                  />
                }
              />
            )}
          </For>
          <SettingsRow
            icon="diamond"
            title={<Trans>Server boosted</Trans>}
            description={<Trans>Celebrate when someone boosts the server.</Trans>}
            control={
              <Dropdown
                width="220px"
                label={t`Server boosted`}
                value={boostChannel() ?? "none"}
                disabled={!canManageServer() || boostChannel() === undefined}
                options={[
                  { value: "none", label: t`Don't post`, icon: "block" },
                  ...textChannels().map((c) => ({ value: c.id, label: c.name, icon: "tag" })),
                ]}
                onChange={(v) => setBoostChannel(v === "none" ? null : v)}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="idle"
        title={<Trans>Idle settings</Trans>}
        description={<Trans>Move people who stopped talking to a quiet channel, so the busy ones stay tidy.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="bedtime"
            title={<Trans>AFK channel</Trans>}
            description={<Trans>People are moved here when idle. They're muted while they're in it.</Trans>}
            control={
              <Dropdown
                width="240px"
                label={t`AFK channel`}
                value={afkChannel() ?? "none"}
                disabled={!canManageServer() || afkSaved() === undefined}
                options={[
                  { value: "none", label: t`No AFK channel`, icon: "block" },
                  ...voiceChannels().map((c) => ({ value: c.id, label: c.name, icon: "volume_up" })),
                ]}
                onChange={(v) => setAfkChannel(v === "none" ? null : v)}
              />
            }
          />
          <SettingsRow
            icon="timer"
            title={<Trans>AFK timeout</Trans>}
            description={<Trans>How long someone can be quiet (no talking, camera or screen share) before they're moved.</Trans>}
            control={
              <Dropdown
                width="240px"
                label={t`AFK timeout`}
                value={String(afkMinutes())}
                disabled={!canManageServer() || !afkChannel()}
                options={AFK_MINUTES.map((m) => ({ value: String(m), label: minutesLabel(m), icon: "schedule" }))}
                onChange={(v) => setAfkMinutes(Number(v))}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <Show when={editGroup.isDirty || boostDirty() || afkDirty()}>
        <SaveBar>
          <span>
            <Show when={editGroup.errors?.error} fallback={<Trans>Careful, you have unsaved changes!</Trans>}>
              <span class="err">
                <Trans>Couldn't save your changes. Try again.</Trans>
              </span>
            </Show>
          </span>
          <button
            type="button"
            class="reset"
            disabled={editGroup.isPending}
            onClick={() => {
              onReset();
              setBoostChannel(boostSaved());
              const [c, m] = (afkSaved() ?? ":5").split(":");
              setAfkChannel(c || null);
              setAfkMinutes(Number(m) || 5);
            }}
          >
            <Trans>Reset</Trans>
          </button>
          <button type="button" class="save" disabled={editGroup.isPending || boostSaving()} onClick={(e) => saveAll(e)}>
            <Show when={editGroup.isPending}>
              <CircularProgress />
            </Show>
            <Trans>Save changes</Trans>
          </button>
        </SaveBar>
      </Show>
    </Page>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    paddingBottom: "80px",
    "& .media": { display: "flex", gap: "20px", padding: "16px", flexWrap: "wrap" },
    "& .media .icon": { flexShrink: 0 },
    "& .media .banner": { flex: 1, minWidth: "240px" },
    "& .cap": { display: "flex", flexDirection: "column", gap: "2px", marginBottom: "8px", fontSize: "12px", fontWeight: 800, color: "var(--md-sys-color-on-surface-variant)" },
    "& .cap small": { fontSize: "11.5px", fontWeight: 500, color: "var(--md-sys-color-outline)" },
    "& .fields": { display: "flex", flexDirection: "column", gap: "14px", padding: "16px" },
  },
});
