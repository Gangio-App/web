import { createFormControl, createFormGroup } from "solid-forms";
import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import type { API } from "stoat.js";

import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { setChannelSlowmode, slowmodeFor } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { CircularProgress, Form2 } from "@revolt/ui";
import { styled } from "styled-system/jsx";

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

  /* eslint-disable solid/reactivity */
  // we want to take the initial value only
  const editGroup = createFormGroup({
    name: createFormControl(props.channel.name),
    description: createFormControl(props.channel.description || ""),
    slowMode: createFormControl(currentSlowmode()),
    icon: createFormControl<string | File[] | null>(
      props.channel.animatedIconURL,
    ),
  });
  /* eslint-enable solid/reactivity */

  function onReset() {
    editGroup.controls.name.setValue(props.channel.name);
    editGroup.controls.description.setValue(props.channel.description || "");
    editGroup.controls.slowMode.setValue(currentSlowmode());
    editGroup.controls.icon.setValue(props.channel.animatedIconURL ?? null);
    for (const control of Object.values(editGroup.controls)) control.markDirty(false);
  }

  async function onSubmit() {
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

    const onlySlowmode =
      !changes.name &&
      changes.description === undefined &&
      !changes.icon &&
      !changes.remove!.length;
    if (!onlySlowmode) await props.channel.edit(changes);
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
            </div>
          </div>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="slowmode"
        title={<Trans>Chat</Trans>}
        description={<Trans>Control how fast people can talk and who can see this channel.</Trans>}
      >
        <SettingsCard>
          <Show when={!isVoice()}>
            <SettingsRow
              icon="timer"
              title={<Trans>Slowmode</Trans>}
              description={<Trans>Members can only send one message per this many seconds.</Trans>}
              control={
                <Dropdown
                  width="140px"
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
    "& .info": { display: "flex", gap: "20px", padding: "16px", flexWrap: "wrap" },
    "& .info .icon": { flexShrink: 0 },
    "& .info .fields": { flex: 1, minWidth: "240px", display: "flex", flexDirection: "column", gap: "14px" },
    "& .cap": { display: "block", marginBottom: "8px", fontSize: "12px", fontWeight: 800, color: "var(--md-sys-color-on-surface-variant)" },
  },
});
