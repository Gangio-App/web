import { createFormControl, createFormGroup } from "solid-forms";
import { Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useMutation } from "@tanstack/solid-query";
import { API, ChannelWebhook } from "stoat.js";

import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { useModals } from "@revolt/modal";
import { CircularProgress, Form2 } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { styled } from "styled-system/jsx";

import { SaveBar } from "../../SaveBar";
import { TextInput } from "../../_layout/Fields";
import { RowButton, SettingsCard, SettingsRow } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

import { useSettingsNavigation } from "../../Settings";

/**
 * Webhook
 */
export function ViewWebhook(props: { webhook: ChannelWebhook }) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();
  const { navigate } = useSettingsNavigation();

  /* eslint-disable solid/reactivity */
  const editGroup = createFormGroup({
    name: createFormControl(props.webhook.name),
    avatar: createFormControl<string | File[] | null>(props.webhook.avatarURL),
  });
  /* eslint-enable solid/reactivity */

  const deleteWebhook = useMutation(() => ({
    mutationFn: () => props.webhook.delete(),
    onSuccess() {
      navigate("webhooks");
    },
    onError: showError,
  }));

  async function onSubmit() {
    const changes: API.DataEditWebhook = {
      remove: [],
    };

    if (editGroup.controls.name.isDirty) {
      changes.name = editGroup.controls.name.value.trim();
    }

    if (editGroup.controls.avatar.isDirty) {
      if (!editGroup.controls.avatar.value) {
        changes.remove!.push("Avatar");
      } else if (Array.isArray(editGroup.controls.avatar.value)) {
        const body = new FormData();
        body.append("file", editGroup.controls.avatar.value[0]);

        const [key, value] = client().authenticationHeader;
        const data: { id: string } = await fetch(
          `${CONFIGURATION.DEFAULT_MEDIA_URL}/avatars`,
          {
            method: "POST",
            body,
            headers: {
              [key]: value,
            },
          },
        ).then((res) => res.json());

        changes.avatar = data.id;
      }
    }

    await props.webhook.edit(changes);
  }

  function onReset() {
    editGroup.controls.name.setValue(props.webhook.name);
    editGroup.controls.avatar.setValue(props.webhook.avatarURL ?? null);
    for (const control of Object.values(editGroup.controls)) control.markDirty(false);
  }

  const submit = Form2.useSubmitHandler(editGroup, onSubmit, onReset);
  const [copied, setCopied] = createSignal(false);

  function copyUrl() {
    navigator.clipboard.writeText(`${CONFIGURATION.DEFAULT_API_URL}/webhooks/${props.webhook.id}/${props.webhook.token}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <Page>
      <SettingsSection id="webhook" title={<Trans>Webhook</Trans>} description={<Trans>The name and picture shown on messages it posts.</Trans>}>
        <SettingsCard>
          <div class="info">
            <div>
              <span class="cap">
                <Trans>Avatar</Trans>
              </span>
              <Form2.FileInput control={editGroup.controls.avatar} accept="image/*" imageJustify={false} />
            </div>
            <div class="fields">
              <TextInput
                label={t`Webhook name`}
                maxLength={32}
                count={editGroup.controls.name.value.length}
                value={editGroup.controls.name.value}
                onInput={(e) => {
                  editGroup.controls.name.setValue(e.currentTarget.value);
                  editGroup.controls.name.markDirty(true);
                }}
              />
            </div>
          </div>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="manage" title={<Trans>Manage</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="link"
            title={<Trans>Webhook URL</Trans>}
            description={<Trans>Keep this secret: anyone with it can post here.</Trans>}
            control={
              <RowButton type="button" onClick={copyUrl}>
                <Symbol size={16}>{copied() ? "check" : "content_copy"}</Symbol>
                {copied() ? t`Copied!` : t`Copy URL`}
              </RowButton>
            }
          />
          <SettingsRow
            icon="delete"
            tone="red"
            title={<span class="danger">{t`Delete webhook`}</span>}
            description={<Trans>Anything using this URL stops working.</Trans>}
            chevron
            onClick={() => !deleteWebhook.isPending && deleteWebhook.mutate()}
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
    "& .info .fields": { flex: 1, minWidth: "240px" },
    "& .cap": { display: "block", marginBottom: "8px", fontSize: "12px", fontWeight: 800, color: "var(--md-sys-color-on-surface-variant)" },
    "& .danger": { color: "var(--md-sys-color-error)" },
  },
});
