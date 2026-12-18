import { For, Show, createEffect, createMemo, createSignal, on } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Channel, Server } from "stoat.js";
import { styled } from "styled-system/jsx";

import { channelMetaFor, saveChannelMeta } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { CircularProgress, ColouredText } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ChannelIconPicker } from "../../ChannelIconPicker";
import { SettingsConfiguration } from ".";
import { SaveBar } from "./SaveBar";
import { Dropdown } from "./_layout/Dropdown";
import { EmptyNote, IconAction, ListItem, TextInput } from "./_layout/Fields";
import { Callout, RowButton, SettingsCard, SettingsRow, Toggle } from "./_layout/Rows";
import { SettingsSection } from "./_layout/Section";

export type CategoryContext = { server: Server; categoryId: string; page?: string };

const VIEW_CHANNEL = 2 ** 20;

const findCategory = (ctx: CategoryContext) => ctx.server.categories?.find((c) => c.id === ctx.categoryId);

/** Channels of this category, in order */
function categoryChannels(ctx: CategoryContext) {
  const ids = findCategory(ctx)?.channels ?? [];
  return ids.map((id) => ctx.server.channels.find((c) => c.id === id)).filter(Boolean) as Channel[];
}

/** Write a new category list to the server */
function saveCategories(ctx: CategoryContext, map: (c: { id: string; title: string; channels: string[] }) => { id: string; title: string; channels: string[] }) {
  return ctx.server.edit({ categories: (ctx.server.categories ?? []).map((c) => map({ ...c, channels: [...c.channels] })) });
}

/**
 * Name, channels and your own sidebar preference
 */
function CategoryOverview(props: { ctx: CategoryContext }) {
  const { t } = useLingui();
  const state = useState();
  const { showError } = useModals();
  const category = () => findCategory(props.ctx);
  const [name, setName] = createSignal(category()?.title ?? "");
  const [saving, setSaving] = createSignal(false);
  const [busy, setBusy] = createSignal(false);

  // follow renames made elsewhere while there's nothing typed
  createEffect(
    on(
      () => category()?.title,
      (title, prev) => {
        if (title !== undefined && name() === (prev ?? title)) setName(title);
      },
    ),
  );

  const dirty = () => name().trim() !== (category()?.title ?? "") && name().trim().length > 0;

  async function saveName() {
    setSaving(true);
    try {
      const title = name().trim();
      await saveCategories(props.ctx, (c) => (c.id === props.ctx.categoryId ? { ...c, title } : c));
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  }

  const channels = () => categoryChannels(props.ctx);
  const others = () => props.ctx.server.channels.filter((c) => !category()?.channels.includes(c.id));

  /** Move a channel into this category, out of any other */
  async function addChannel(id: string) {
    setBusy(true);
    try {
      await saveCategories(props.ctx, (c) => ({
        ...c,
        channels: c.id === props.ctx.categoryId ? [...c.channels.filter((x) => x !== id), id] : c.channels.filter((x) => x !== id),
      }));
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  async function removeChannel(id: string) {
    setBusy(true);
    try {
      await saveCategories(props.ctx, (c) => (c.id === props.ctx.categoryId ? { ...c, channels: c.channels.filter((x) => x !== id) } : c));
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  const where = (id: string) => props.ctx.server.categories?.find((c) => c.channels.includes(id))?.title;
  const hintFor = (id: string) => {
    const category = where(id);
    return category ? t`Now in ${category}` : undefined;
  };

  const currentCatMeta = () => channelMetaFor(props.ctx.server.id)?.[props.ctx.categoryId];

  async function saveCategoryIcon(icon: string | null, color: string | null) {
    try {
      await saveChannelMeta(
        state.auth.getSession()?.token,
        props.ctx.server.id,
        props.ctx.categoryId,
        {
          ...(icon ? { icon } : {}),
          ...(color ? { color } : {}),
        },
      );
    } catch (err) {
      showError(err);
    }
  }

  return (
    <Page>
      <SettingsSection id="overview" title={<Trans>Category</Trans>} description={<Trans>Categories group channels in the sidebar.</Trans>}>
        <SettingsCard>
          <div class="pad">
            <TextInput
              label={t`Category name`}
              maxLength={32}
              count={name().length}
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
              onKeyDown={(e) => e.key === "Enter" && dirty() && saveName()}
            />
          </div>
          <SettingsRow
            icon="mood"
            title={<Trans>Category icon & color</Trans>}
            description={<Trans>Custom symbol or emoji and accent color shown in the channel list.</Trans>}
            control={
              <ChannelIconPicker
                icon={currentCatMeta()?.icon ?? null}
                color={currentCatMeta()?.color ?? null}
                fallbackIcon="folder"
                onChange={(ic, col) => void saveCategoryIcon(ic, col)}
              />
            }
          />
          <SettingsRow
            icon="unfold_less"
            title={<Trans>Collapsed in my sidebar</Trans>}
            description={<Trans>Only changes it for you. Unread channels still show.</Trans>}
            control={
              <Toggle
                checked={!state.layout.getSectionState(props.ctx.categoryId, true)}
                onChange={(collapsed) => state.layout.setSectionState(props.ctx.categoryId, !collapsed, true)}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="channels"
        title={<Trans>Channels</Trans>}
        description={<Trans>Channels in this category. Drag them in the sidebar to change the order.</Trans>}
      >
        <div class="add">
          <Dropdown
            width="100%"
            label={t`Add a channel`}
            placeholder={t`Move a channel into this category…`}
            value={"" as string}
            disabled={busy() || !others().length}
            options={others().map((c) => ({
              value: c.id,
              label: c.name,
              icon: c.isVoice ? "volume_up" : "tag",
              hint: hintFor(c.id),
            }))}
            onChange={addChannel}
          />
          <Show when={busy()}>
            <CircularProgress />
          </Show>
        </div>
        <SettingsCard>
          <For
            each={channels()}
            fallback={<EmptyNote icon="folder_open" title={<Trans>No channels here yet</Trans>} text={<Trans>Add one above.</Trans>} />}
          >
            {(channel) => (
              <ListItem
                media={<Symbol size={20}>{channel.isVoice ? "volume_up" : "tag"}</Symbol>}
                title={channel.name}
                subtitle={channel.description ?? undefined}
                actions={
                  <IconAction
                    data-danger
                    disabled={busy()}
                    use:floating={{ tooltip: { placement: "top", content: t`Remove from category` } }}
                    onClick={() => removeChannel(channel.id)}
                  >
                    <Symbol size={18}>close</Symbol>
                  </IconAction>
                }
              />
            )}
          </For>
        </SettingsCard>
      </SettingsSection>

      <Show when={dirty()}>
        <SaveBar>
          <span>
            <Trans>Careful, you have unsaved changes!</Trans>
          </span>
          <button type="button" class="reset" disabled={saving()} onClick={() => setName(category()?.title ?? "")}>
            <Trans>Reset</Trans>
          </button>
          <button type="button" class="save" disabled={saving()} onClick={saveName}>
            <Show when={saving()}>
              <CircularProgress />
            </Show>
            <Trans>Save changes</Trans>
          </button>
        </SaveBar>
      </Show>
    </Page>
  );
}

type Overrides = { def: [number, number]; roles: Record<string, [number, number]> };

function overridesOf(channel: Channel): Overrides {
  const roles: Overrides["roles"] = {};
  for (const [id, o] of Object.entries(channel.rolePermissions ?? {})) {
    const a = Number(o?.a ?? 0),
      d = Number(o?.d ?? 0);
    if (a || d) roles[id] = [a, d];
  }
  return { def: [Number(channel.defaultPermissions?.a ?? 0), Number(channel.defaultPermissions?.d ?? 0)], roles };
}

function sameOverrides(a: Overrides, b: Overrides) {
  if (a.def[0] !== b.def[0] || a.def[1] !== b.def[1]) return false;
  const keys = new Set([...Object.keys(a.roles), ...Object.keys(b.roles)]);
  for (const k of keys) {
    const x = a.roles[k] ?? [0, 0],
      y = b.roles[k] ?? [0, 0];
    if (x[0] !== y[0] || x[1] !== y[1]) return false;
  }
  return true;
}

/**
 * Bulk permission tools for every channel in the category
 */
function CategoryPermissions(props: { ctx: CategoryContext }) {
  const { t } = useLingui();
  const { showError, openModal } = useModals();
  const channels = () => categoryChannels(props.ctx);
  const [source, setSource] = createSignal<string>(channels()[0]?.id ?? "");
  const [progress, setProgress] = createSignal<{ done: number; total: number }>();

  const sourceChannel = createMemo(() => channels().find((c) => c.id === source()) ?? channels()[0]);
  const outOfSync = () => {
    const src = sourceChannel();
    if (!src) return [];
    const base = overridesOf(src);
    return channels().filter((c) => c.id !== src.id && !sameOverrides(base, overridesOf(c)));
  };

  // a category is private when @everyone is denied View Channel everywhere inside it
  const isPrivate = () => channels().length > 0 && channels().every((c) => (Number(c.defaultPermissions?.d ?? 0) & VIEW_CHANNEL) === VIEW_CHANNEL);

  async function run(targets: Channel[], apply: (c: Channel) => Promise<unknown>) {
    setProgress({ done: 0, total: targets.length });
    try {
      for (const c of targets) {
        await apply(c);
        setProgress((p) => p && { ...p, done: p.done + 1 });
      }
    } catch (err) {
      showError(err);
    } finally {
      setProgress();
    }
  }

  async function sync() {
    const src = sourceChannel();
    if (!src) return;
    const base = overridesOf(src);
    await run(outOfSync(), async (c) => {
      const mine = overridesOf(c);
      if (mine.def[0] !== base.def[0] || mine.def[1] !== base.def[1]) {
        await c.setPermissions(undefined, { allow: base.def[0], deny: base.def[1] });
      }
      const keys = new Set([...Object.keys(base.roles), ...Object.keys(mine.roles)]);
      for (const role of keys) {
        const want = base.roles[role] ?? [0, 0],
          have = mine.roles[role] ?? [0, 0];
        if (want[0] !== have[0] || want[1] !== have[1]) {
          await c.setPermissions(role, { allow: want[0], deny: want[1] });
        }
      }
    });
  }

  async function setPrivate(next: boolean) {
    await run(channels(), async (c) => {
      const [a, d] = overridesOf(c).def;
      const allow = a & ~VIEW_CHANNEL;
      const deny = next ? d | VIEW_CHANNEL : d & ~VIEW_CHANNEL;
      if (allow !== a || deny !== d) await c.setPermissions(undefined, { allow, deny });
    });
  }

  const progressText = () => {
    const p = progress()!;
    const done = p.done,
      total = p.total;
    return t`Updating channels… ${done}/${total}`;
  };

  const syncHint = () => {
    const count = outOfSync().length;
    return count ? t`${count} channels have different permissions.` : t`Every channel already matches.`;
  };

  return (
    <Page>
      <Callout>
        <span>
          <Symbol size={22}>info</Symbol>
        </span>
        <div>
          <strong>
            <Trans>Category permissions</Trans>
          </strong>
          <Trans>Gangio stores permissions on each channel. These tools change every channel in this category at once.</Trans>
        </div>
      </Callout>

      <SettingsSection id="private" title={<Trans>Private category</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="lock"
            title={<Trans>Make private</Trans>}
            description={<Trans>Hide every channel in here from @everyone. Give roles View Channel to let them in.</Trans>}
            control={<Toggle checked={isPrivate()} disabled={!!progress() || !channels().length} onChange={setPrivate} />}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="sync"
        title={<Trans>Sync permissions</Trans>}
        description={<Trans>Copy one channel's permissions (@everyone and every role) to all the others in this category.</Trans>}
      >
        <Show when={channels().length > 1} fallback={<EmptyNote icon="sync_disabled" title={<Trans>Needs at least two channels</Trans>} />}>
          <SettingsCard>
            <SettingsRow
              icon="sync"
              title={<Trans>Copy from</Trans>}
              description={syncHint()}
              control={
                <Dropdown
                  width="200px"
                  label={t`Copy from`}
                  value={sourceChannel()?.id ?? ""}
                  options={channels().map((c) => ({ value: c.id, label: c.name, icon: c.isVoice ? "volume_up" : "tag" }))}
                  onChange={setSource}
                />
              }
            />
            <For each={channels().filter((c) => c.id !== sourceChannel()?.id)}>
              {(c) => {
                const synced = () => !outOfSync().includes(c);
                return (
                  <ListItem
                    media={<Symbol size={20}>{c.isVoice ? "volume_up" : "tag"}</Symbol>}
                    title={c.name}
                    subtitle={synced() ? t`In sync` : t`Different permissions`}
                    actions={
                      <>
                        <span class="state" data-ok={synced() ? "" : undefined}>
                          <Symbol size={18}>{synced() ? "check_circle" : "error"}</Symbol>
                        </span>
                        <IconAction
                          use:floating={{ tooltip: { placement: "top", content: t`Edit channel permissions` } }}
                          onClick={() => openModal({ type: "settings", config: "channel", context: c, page: "permissions" })}
                        >
                          <Symbol size={18}>tune</Symbol>
                        </IconAction>
                      </>
                    }
                  />
                );
              }}
            </For>
          </SettingsCard>
          <div class="actions">
            <Show when={progress()}>
              <span class="progress">
                <CircularProgress />
                {progressText()}
              </span>
            </Show>
            <RowButton type="button" disabled={!!progress() || !outOfSync().length} onClick={sync}>
              <Symbol size={16}>sync</Symbol>
              <Trans>Sync all channels</Trans>
            </RowButton>
          </div>
        </Show>
      </SettingsSection>
    </Page>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    paddingBottom: "80px",
    "& .pad": { padding: "16px" },
    "& .add": { display: "flex", alignItems: "center", gap: "10px" },
    "& .actions": { display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "12px" },
    "& .progress": { display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .state": { display: "grid", color: "var(--md-sys-color-error)" },
    "& .state[data-ok]": { color: "#10b981" },
  },
});

const Config: SettingsConfiguration<CategoryContext> = {
  title(ctx, key) {
    return ctx.entries.flatMap((c) => c.entries).find((e) => e.id === key)?.title as string;
  },

  /* eslint-disable solid/components-return-once */
  render(props, ctx) {
    return (
      <Show
        when={findCategory(ctx)}
        fallback={<EmptyNote icon="folder_off" title={<Trans>This category was deleted</Trans>} />}
      >
        {props.page() === "permissions" ? <CategoryPermissions ctx={ctx} /> : <CategoryOverview ctx={ctx} />}
      </Show>
    );
  },
  /* eslint-enable solid/components-return-once */

  list(ctx) {
    const { openModal } = useModals();
    const canManage = ctx.server.havePermission("ManageChannel");
    const canPerms = ctx.server.havePermission("ManagePermissions");

    return {
      context: ctx,
      entries: [
        {
          title: findCategory(ctx)?.title ?? "",
          entries: [
            {
              id: "overview",
              icon: <Symbol size={20}>folder</Symbol>,
              title: <Trans>Overview</Trans>,
              hidden: !canManage,
              sections: [
                { id: "overview", title: <Trans>Category</Trans> },
                { id: "channels", title: <Trans>Channels</Trans> },
              ],
            },
            {
              id: "permissions",
              icon: <Symbol size={20}>shield_person</Symbol>,
              title: <Trans>Permissions</Trans>,
              hidden: !canPerms,
            },
          ],
        },
        {
          hidden: !canManage,
          entries: [
            {
              icon: <Symbol size={20}>delete</Symbol>,
              title: (
                <ColouredText colour="var(--md-sys-color-error)">
                  <Trans>Delete Category</Trans>
                </ColouredText>
              ),
              onClick() {
                openModal({ type: "delete_category", server: ctx.server, categoryId: ctx.categoryId });
              },
            },
          ],
        },
      ],
    };
  },
};

export default Config;
