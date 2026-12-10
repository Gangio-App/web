import { createFormControl, createFormGroup } from "solid-forms";
import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Server } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { maxEmojiFor } from "@revolt/common/lib/gangio";
import { useError } from "@revolt/i18n";
import { useModals } from "@revolt/modal";
import { Avatar, CircularProgress, Form2 } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EmptyNote, PrimaryButton, SearchBox, TextInput, Toolbar } from "../../_layout/Fields";
import { SettingsCard } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

/**
 * Upload and browse server emojis
 */
export function EmojiList(props: { server: Server }) {
  const err = useError();
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const [search, setSearch] = createSignal("");

  const max = () => maxEmojiFor(props.server.id);
  const used = () => props.server.emojis.length;
  const full = () => used() >= max();

  const editGroup = createFormGroup({
    name: createFormControl("", { required: true }),
    file: createFormControl<string | File[] | null>(null, { required: true }),
  });

  async function onSubmit() {
    if (full()) throw new Error(t`No emoji slots left`);

    const body = new FormData();
    body.append("file", editGroup.controls.file.value![0]);

    const [key, value] = client().authenticationHeader;
    const res = await fetch(`${CONFIGURATION.DEFAULT_MEDIA_URL}/emojis`, {
      method: "POST",
      body,
      headers: { [key]: value },
    });

    if (!res.ok) throw new Error(`Failed to upload emoji: ${res.statusText}`);

    const data: { id: string } = await res.json();
    if (!data.id) throw new Error("Failed to upload emoji: No ID returned from server");

    await props.server.createEmoji(data.id, { name: editGroup.controls.name.value });
  }

  function onReset() {
    editGroup.controls.name.setValue("");
    editGroup.controls.file.setValue(null);
  }

  const submit = Form2.useSubmitHandler(editGroup, onSubmit, onReset);

  const emojis = () => {
    const q = search().trim().toLowerCase();
    const list = props.server.emojis.toSorted((b, a) => a.id.localeCompare(b.id));
    return q ? list.filter((e) => e.name.toLowerCase().includes(q)) : list;
  };

  const slotsText = () => {
    const left = max() - used();
    return t`${left} slots left`;
  };
  const pct = () => Math.min(100, (used() / Math.max(1, max())) * 100);

  return (
    <Page>
      <SettingsSection
        id="upload"
        title={<Trans>Upload emoji</Trans>}
        description={<Trans>Add custom emoji anyone in the server can use. Names can only use letters, numbers and underscores.</Trans>}
      >
        <SettingsCard>
          <form class="upload" onSubmit={submit}>
            <div class="file">
              <Form2.FileInput control={editGroup.controls.file} accept="image/*" imageJustify={false} allowRemoval={false} />
            </div>
            <div class="right">
              <TextInput
                label={t`Emoji name`}
                maxLength={32}
                placeholder="party_parrot"
                value={editGroup.controls.name.value}
                onInput={(e) => {
                  const name = e.currentTarget.value.toLowerCase().replace(/[^a-z0-9_]/g, "_");
                  editGroup.controls.name.setValue(name);
                  editGroup.controls.name.markDirty(true);
                }}
              />
              <div class="actions">
                <PrimaryButton type="submit" disabled={full() || editGroup.isPending || !editGroup.isValid}>
                  <Show when={editGroup.isPending} fallback={<Symbol size={18}>upload</Symbol>}>
                    <CircularProgress />
                  </Show>
                  <Trans>Upload</Trans>
                </PrimaryButton>
                <Show when={editGroup.errors?.error}>
                  <span class="err">{err(editGroup.errors!.error)}</span>
                </Show>
              </div>
            </div>
          </form>
          <div class="slots">
            <div class="meta">
              <span>
                <Trans>Emoji slots</Trans>
              </span>
              <span>
                {used()}/{max()}
              </span>
            </div>
            <div class="bar">
              <i style={{ width: `${pct()}%` }} data-full={full() ? "" : undefined} />
            </div>
            <small>
              <Show when={!full()} fallback={<Trans>All slots used. Boost the server for more.</Trans>}>
                {slotsText()}
              </Show>
            </small>
          </div>
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="list" title={<Trans>Emojis</Trans>}>
        <Show when={props.server.emojis.length > 0}>
          <Toolbar>
            <SearchBox placeholder={t`Search emojis`} value={search()} onInput={(e) => setSearch(e.currentTarget.value)} />
          </Toolbar>
        </Show>
        <SettingsCard>
          <Show
            when={emojis().length}
            fallback={
              <EmptyNote
                icon="add_reaction"
                title={search() ? <Trans>No emojis match</Trans> : <Trans>No emojis yet</Trans>}
                text={search() ? undefined : <Trans>Upload your first one above.</Trans>}
              />
            }
          >
            <div class="grid">
              <For each={emojis()}>
                {(emoji) => (
                  <button class="emoji" onClick={() => openModal({ type: "emoji_preview", emoji })}>
                    <img src={emoji.url} alt={emoji.name} loading="lazy" draggable={false} />
                    <span class="name">:{emoji.name}:</span>
                    <span class="by">
                      <Avatar size={14} fallback={emoji.creator?.displayName} src={emoji.creator?.animatedAvatarURL} />
                      {emoji.creator?.displayName}
                    </span>
                  </button>
                )}
              </For>
            </div>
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
    "& .upload": { display: "flex", gap: "20px", padding: "16px", alignItems: "flex-start", flexWrap: "wrap" },
    "& .file": { flexShrink: 0 },
    "& .right": { flex: 1, minWidth: "220px", display: "flex", flexDirection: "column", gap: "12px" },
    "& .actions": { display: "flex", alignItems: "center", gap: "12px" },
    "& .err": { fontSize: "13px", color: "var(--md-sys-color-error)" },
    "& .slots": { display: "flex", flexDirection: "column", gap: "6px", padding: "14px 16px" },
    "& .slots .meta": { display: "flex", justifyContent: "space-between", fontSize: "12.5px", fontWeight: 700 },
    "& .slots small": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .bar": { height: "6px", borderRadius: "999px", overflow: "hidden", background: "var(--md-sys-color-surface-container-highest)" },
    "& .bar i": { display: "block", height: "100%", borderRadius: "inherit", background: "var(--md-sys-color-primary)", transition: "width 0.3s" },
    "& .bar i[data-full]": { background: "var(--md-sys-color-error)" },
    "& .grid": {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))",
      gap: "8px",
      padding: "12px",
    },
    "& .emoji": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      minWidth: 0,
      padding: "14px 8px 10px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.12s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .emoji img": { width: "40px", height: "40px", objectFit: "contain" },
    "& .emoji .name": { maxWidth: "100%", fontSize: "12.5px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .emoji .by": {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      maxWidth: "100%",
      fontSize: "11px",
      color: "var(--md-sys-color-on-surface-variant)",
      overflow: "hidden",
      whiteSpace: "nowrap",
    },
  },
});
