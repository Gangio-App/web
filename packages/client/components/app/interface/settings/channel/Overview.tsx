import { createFormControl, createFormGroup } from "solid-forms";
import { forumOptions } from "@revolt/common/lib/threads";
import { createEffect, createResource, createSignal, on, Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { API } from "stoat.js";

import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import {
  channelMetaFor,
  saveChannelMeta,
  setChannelSlowmode,
  slowmodeFor,
} from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { CircularProgress, Form2 } from "@revolt/ui";
import { styled } from "styled-system/jsx";

import { ChannelIconPicker } from "../../../ChannelIconPicker";
import { SaveBar } from "../SaveBar";
import { Dropdown } from "../_layout/Dropdown";
import { TextArea, TextInput } from "../_layout/Fields";
import { SettingsCard, SettingsRow, Toggle } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

import { ChannelSettingsProps } from "../ChannelSettings";

/**
 * Channel overview
 */
export default function ChannelOverview(props: ChannelSettingsProps) {
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const state = useState();
  const currentSlowmode = () =>
    String(slowmodeFor(props.channel.id) || props.channel.slowMode || 0);
  const currentMeta = () =>
    props.channel.serverId
      ? channelMetaFor(props.channel.serverId)?.[props.channel.id]
      : undefined;
  const fallbackChannelIcon = () => {
    const kind = currentMeta()?.kind;
    if (kind === "link") return "link";
    if (kind === "media") return "photo_library";
    if (props.channel.isVoice) return "volume_up";
    return "tag";
  };

  /* eslint-disable solid/reactivity */
  // we want to take the initial value only
  const initialMeta = currentMeta();
  const editGroup = createFormGroup({
    name: createFormControl(props.channel.name),
    description: createFormControl(props.channel.description || ""),
    seats: createFormControl(String(props.channel.voiceLimit ?? 0)),
    slowMode: createFormControl(currentSlowmode()),
    icon: createFormControl<string | File[] | null>(
      props.channel.animatedIconURL,
    ),
    customIcon: createFormControl<string | null>(initialMeta?.icon ?? null),
    customColor: createFormControl<string | null>(initialMeta?.color ?? null),
    linkUrl: createFormControl(initialMeta?.url ?? ""),
    archive: createFormControl("0"),
    tags: createFormControl(""),
    hideDownloads: createFormControl(false),
  });
  /* eslint-enable solid/reactivity */

  // thread settings are kept apart from the channel, so they load on their own
  const [tagsWrong, setTagsWrong] = createSignal(false);
  const [threads, { mutate: setThreads }] = createResource(
    () =>
      props.channel.type === "TextChannel" && props.channel.server?.havePermission("ManageServer")
        ? props.channel.id
        : undefined,
    (id) => forumOptions(state.auth.getSession()?.token, id).catch(() => undefined),
  );
  const isMedia = () => currentMeta()?.kind === "media";

  function resetThreads() {
    const saved = threads();
    setTagsWrong(false);
    editGroup.controls.archive.setValue(String(saved?.archiveHours ?? 0));
    editGroup.controls.tags.setValue(saved?.tags.join(", ") ?? "");
    editGroup.controls.hideDownloads.setValue(saved?.hideDownloads ?? false);
    for (const key of ["archive", "tags", "hideDownloads"] as const) editGroup.controls[key].markDirty(false);
  }
  createEffect(on(() => threads.state, (s) => s === "ready" && resetThreads()));

  async function saveThreads() {
    const { archive, tags, hideDownloads } = editGroup.controls;
    if (!threads() || !(archive.isDirty || tags.isDirty || hideDownloads.isDirty)) return;
    const list = tags.value.split(",").map((x) => x.trim()).filter(Boolean);
    const wrong = list.length > 20 || list.some((x) => !/^[\p{L}\p{N}_-]{1,24}$/u.test(x));
    setTagsWrong(wrong);
    if (wrong) throw new Error("Invalid tags");
    setThreads(
      await forumOptions(state.auth.getSession()?.token, props.channel.id, {
        tags: list,
        archiveHours: Number(archive.value),
        hideDownloads: hideDownloads.value,
      }),
    );
  }

  function onReset() {
    editGroup.setErrors(null);
    resetThreads();
    const meta = currentMeta();
    editGroup.controls.name.setValue(props.channel.name);
    editGroup.controls.description.setValue(props.channel.description || "");
    editGroup.controls.seats.setValue(String(props.channel.voiceLimit ?? 0));
    editGroup.controls.slowMode.setValue(currentSlowmode());
    editGroup.controls.icon.setValue(props.channel.animatedIconURL ?? null);
    editGroup.controls.customIcon.setValue(meta?.icon ?? null);
    editGroup.controls.customColor.setValue(meta?.color ?? null);
    editGroup.controls.linkUrl.setValue(meta?.url ?? "");
    for (const control of Object.values(editGroup.controls)) control.markDirty(false);
  }

  async function onSubmit() {
    await saveThreads();

    const changes: API.DataEditChannel = {
      remove: [],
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

    if (editGroup.controls.slowMode.isDirty) {
      const slowMode = parseInt(editGroup.controls.slowMode.value, 10);
      if (!isNaN(slowMode)) {
        await setChannelSlowmode(
          state.auth.getSession()?.token,
          props.channel.id,
          slowMode,
        );
      }
    }

    if (editGroup.controls.icon.isDirty) {
      if (!editGroup.controls.icon.value) {
        changes.remove!.push("Icon");
      } else if (Array.isArray(editGroup.controls.icon.value)) {
        const body = new FormData();
        body.append("file", editGroup.controls.icon.value[0]);

        const [key, value] = client().authenticationHeader;
        const data: { id: string } = await fetch(
          `${CONFIGURATION.DEFAULT_MEDIA_URL}/icons`,
          {
            method: "POST",
            body,
            headers: {
              [key]: value,
            },
          },
        ).then((res) => res.json());

        changes.icon = data.id;
      }
    }

    if (
      (editGroup.controls.customIcon.isDirty ||
        editGroup.controls.customColor.isDirty ||
        editGroup.controls.linkUrl.isDirty) &&
      props.channel.serverId
    ) {
      const existing = currentMeta();
      await saveChannelMeta(
        state.auth.getSession()?.token,
        props.channel.serverId,
        props.channel.id,
        {
          ...(existing?.kind ? { kind: existing.kind } : {}),
          ...(existing?.kind === "link"
            ? { url: editGroup.controls.linkUrl.value.trim() }
            : existing?.url
              ? { url: existing.url }
              : {}),
          ...(editGroup.controls.customIcon.value
            ? { icon: editGroup.controls.customIcon.value }
            : {}),
          ...(editGroup.controls.customColor.value
            ? { color: editGroup.controls.customColor.value }
            : {}),
        },
      );
    }

    if (props.channel.isVoice && editGroup.controls.seats.isDirty) {
      const limit = Number(editGroup.controls.seats.value);
      changes.voice = limit ? { max_users: limit } : {};
    }
    const onlyMetaOrSlowmode =
      !changes.voice &&
      !changes.name &&
      changes.description === undefined &&
      !changes.icon &&
      !changes.remove!.length;
    if (!onlyMetaOrSlowmode) await props.channel.edit(changes);
  }

  const submit = Form2.useSubmitHandler(editGroup, onSubmit, onReset);

  const SLOWMODE: [string, string][] = [
    ["0", t`Off`],
    ["5", "5s"],
    ["10", "10s"],
    ["15", "15s"],
    ["30", "30s"],
    ["60", "1m"],
    ["120", "2m"],
    ["300", "5m"],
    ["600", "10m"],
    ["900", "15m"],
    ["1800", "30m"],
    ["3600", "1h"],
    ["7200", "2h"],
    ["21600", "6h"],
  ];

  const isVoice = () => props.channel.isVoice;

  return (
    <Page>
      <SettingsSection
        id="overview"
        title={<Trans>Channel info</Trans>}
        description={<Trans>Name, topic and icon shown in the channel list and header.</Trans>}
      >
        <SettingsCard>
          <div class="info">
            <div class="icon">
              <span class="cap">
                <Trans>Icon</Trans>
              </span>
              <Form2.FileInput control={editGroup.controls.icon} accept="image/*" imageJustify={false} />
            </div>
            <div class="fields">
              <TextInput
                label={t`Channel name`}
                maxLength={32}
                count={editGroup.controls.name.value.length}
                value={editGroup.controls.name.value}
                onInput={(e) => {
                  editGroup.controls.name.setValue(e.currentTarget.value);
                  editGroup.controls.name.markDirty(true);
                }}
              />
              <TextArea
                label={t`Channel topic`}
                maxLength={1024}
                count={editGroup.controls.description.value.length}
                placeholder={t`This channel is about...`}
                value={editGroup.controls.description.value}
                onInput={(e) => {
                  editGroup.controls.description.setValue(e.currentTarget.value);
                  editGroup.controls.description.markDirty(true);
                }}
              />
              <Show when={currentMeta()?.kind === "link"}>
                <TextInput
                  label={t`Destination URL`}
                  maxLength={512}
                  placeholder="https://example.com"
                  value={editGroup.controls.linkUrl.value}
                  onInput={(e) => {
                    editGroup.controls.linkUrl.setValue(e.currentTarget.value);
                    editGroup.controls.linkUrl.markDirty(true);
                  }}
                />
              </Show>
            </div>
          </div>
          <SettingsRow
            icon="mood"
            title={<Trans>Sidebar icon & color</Trans>}
            description={<Trans>Custom symbol or emoji and accent color shown in the channel list.</Trans>}
            control={
              <ChannelIconPicker
                icon={editGroup.controls.customIcon.value}
                color={editGroup.controls.customColor.value}
                fallbackIcon={fallbackChannelIcon()}
                onChange={(ic, col) => {
                  editGroup.controls.customIcon.setValue(ic);
                  editGroup.controls.customIcon.markDirty(true);
                  editGroup.controls.customColor.setValue(col);
                  editGroup.controls.customColor.markDirty(true);
                }}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="slowmode"
        title={<Trans>Chat</Trans>}
        description={<Trans>Control how fast people can talk and who can see this channel.</Trans>}
      >
        <SettingsCard>
          <Show when={isVoice()}>
            <SettingsRow icon="groups" title="Room capacity"
              description="Members who manage channels can join a full room."
              control={<Dropdown mono width="150px" label="Room capacity"
                value={editGroup.controls.seats.value}
                options={[...new Set([0,2,3,4,5,6,8,10,12,16,20,25,32,50,99,props.channel.voiceLimit ?? 0])].map(n => ({value:String(n),label:n ? n + " people" : "Unlimited"}))}
                onChange={value => {
                  editGroup.controls.seats.setValue(value);
                  editGroup.controls.seats.markDirty(true);
                }} />}
            />
          </Show>
          <Show when={!isVoice()}>
            <SettingsRow
              icon="timer"
              title={<Trans>Slowmode</Trans>}
              description={<Trans>Members can only send one message per this many seconds.</Trans>}
              control={
                <Dropdown
                  mono
                  width="150px"
                  label={t`Slowmode`}
                  value={editGroup.controls.slowMode.value}
                  options={SLOWMODE.map(([value, label]) => ({ value, label }))}
                  onChange={(v) => {
                    editGroup.controls.slowMode.setValue(v);
                    editGroup.controls.slowMode.markDirty(true);
                  }}
                />
              }
            />
          </Show>
          <Show when={threads()}>
            <SettingsRow
              icon="inventory_2"
              title={<Trans>Archive inactive threads</Trans>}
              description={<Trans>Threads with no new messages for this long are closed.</Trans>}
              control={
                <Dropdown
                  mono
                  width="150px"
                  label={t`Archive inactive threads`}
                  value={editGroup.controls.archive.value}
                  options={[
                    { value: "0", label: t`Never` },
                    { value: "24", label: t`1 day` },
                    { value: "72", label: t`3 days` },
                    { value: "168", label: t`7 days` },
                  ]}
                  onChange={(v) => {
                    editGroup.controls.archive.setValue(v);
                    editGroup.controls.archive.markDirty(true);
                  }}
                />
              }
            />
          </Show>
          <Show when={threads() && isMedia()}>
            <SettingsRow
              icon="sell"
              title={<Trans>Post tags</Trans>}
              description={<Trans>Up to 20 single words, separated by commas.</Trans>}
              below={
                <TextInput
                  aria-label={t`Post tags`}
                  value={editGroup.controls.tags.value}
                  hint={
                    <Show when={tagsWrong()}>
                      <span class="wrong" role="alert">
                        <Trans>Use up to 20 tags of one word each, 24 characters at most.</Trans>
                      </span>
                    </Show>
                  }
                  onInput={(e) => {
                    setTagsWrong(false);
                    editGroup.controls.tags.setValue(e.currentTarget.value);
                    editGroup.controls.tags.markDirty(true);
                  }}
                />
              }
            />
            <SettingsRow
              icon="file_download_off"
              title={<Trans>Hide media download buttons</Trans>}
              control={
                <Toggle
                  checked={editGroup.controls.hideDownloads.value}
                  onChange={() => {
                    editGroup.controls.hideDownloads.setValue(!editGroup.controls.hideDownloads.value);
                    editGroup.controls.hideDownloads.markDirty(true);
                  }}
                />
              }
            />
          </Show>
          <SettingsRow
            icon="explicit"
            tone="red"
            title={<Trans>Age-restricted channel</Trans>}
            description={<Trans>Members have to confirm they're over 18 before they can open this channel.</Trans>}
            control={
              <Toggle
                checked={!!props.channel.mature}
                onChange={() => openModal({ type: "channel_toggle_mature", channel: props.channel })}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="advanced" title={<Trans>Advanced</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="content_copy"
            title={<Trans>Copy channel ID</Trans>}
            description={props.channel.id}
            chevron
            onClick={() => navigator.clipboard.writeText(props.channel.id)}
          />
        </SettingsCard>
      </SettingsSection>

      <Show when={editGroup.isDirty}>
        <SaveBar>
          <span>
            <Show when={editGroup.errors?.error} fallback={<Trans>Careful, you have unsaved changes!</Trans>}>
              <span class="err">
                <Trans>Couldn't save your changes. Try again.</Trans>
              </span>
            </Show>
          </span>
          <button type="button" class="reset" disabled={editGroup.isPending} onClick={onReset}>
            <Trans>Reset</Trans>
          </button>
          <button type="button" class="save" disabled={editGroup.isPending} onClick={(e) => submit(e as never)}>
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
    "& .wrong": { color: "var(--md-sys-color-error)" },
    "& .info": { display: "flex", gap: "20px", padding: "16px", flexWrap: "wrap" },
    "& .info .icon": { flexShrink: 0 },
    "& .info .fields": { flex: 1, minWidth: "240px", display: "flex", flexDirection: "column", gap: "14px" },
    "& .cap": { display: "block", marginBottom: "8px", fontSize: "12px", fontWeight: 800, color: "var(--md-sys-color-on-surface-variant)" },
  },
});
