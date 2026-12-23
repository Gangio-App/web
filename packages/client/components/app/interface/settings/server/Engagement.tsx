import { For, Index, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { WelcomeCard } from "@revolt/app/interface/WelcomeScreen";
import { WelcomeScreen, perksConfig, savePerks } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ServerSettingsProps } from "../ServerSettings";
import { Dropdown } from "../_layout/Dropdown";
import { Card, Editor, Layout, Muted, PreviewCol, SaveBar, Section, Switch } from "./ServerTagSettings";

const MAX_CHANNELS = 5;
const MAX_ROLES = 8;
const MAX_DESCRIPTION = 200;
const MAX_TEXT = 60;

const same = (a: WelcomeScreen, b: WelcomeScreen) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Engagement: the welcome screen new members see
 */
export function Engagement(props: ServerSettingsProps) {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;

  const [config, { mutate }] = createResource(() =>
    perksConfig(token(), props.server.id).catch(() => null),
  );

  const saved = (): WelcomeScreen =>
    config()?.welcome ?? { enabled: false, description: "", channels: [] };
  const [draft, setDraft] = createSignal<WelcomeScreen>();
  const current = () => draft() ?? saved();
  const edit = (patch: Partial<WelcomeScreen>) => setDraft({ ...current(), ...patch });
  const editChannel = (i: number, patch: Partial<WelcomeScreen["channels"][number]>) =>
    edit({ channels: current().channels.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const move = (i: number, by: number) => {
    const list = [...current().channels];
    const [item] = list.splice(i, 1);
    list.splice(i + by, 0, item);
    edit({ channels: list });
  };

  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  const textChannels = () => props.server.channels.filter((c) => c.type === "TextChannel" && !c.isVoice);
  const unused = () => textChannels().filter((c) => !current().channels.some((w) => w.channel === c.id));
  // roles anyone could pick safely: no moderation powers
  const RISKY = [0, 1, 2, 3, 4, 6, 7, 8, 9, 11, 13, 23, 24].reduce((m, b) => m | (1n << BigInt(b)), 0n);
  const pickable = () =>
    props.server.orderedRoles.filter((r) => (BigInt(r.permissions?.a ?? 0) & RISKY) === 0n);
  const unusedRoles = () => pickable().filter((r) => !(current().roles ?? []).some((w) => w.role === r.id));
  const editRole = (i: number, patch: Partial<NonNullable<WelcomeScreen["roles"]>[number]>) =>
    edit({ roles: (current().roles ?? []).map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const dirty = () => !!draft() && !same(draft()!, saved());

  function addChannel() {
    const next = unused()[0];
    if (!next) return;
    edit({ channels: [...current().channels, { channel: next.id, emoji: "💬", text: "" }] });
  }

  async function save() {
    setBusy(true);
    setError();
    try {
      const welcome = {
        ...current(),
        description: current().description.trim(),
        channels: current().channels.map((c) => ({ ...c, text: c.text.trim() })),
        roles: (current().roles ?? []).map((c) => ({ ...c, text: c.text.trim() })),
      };
      await savePerks(token(), props.server.id, { welcome });
      mutate((c) => (c ? { ...c, welcome } : c));
      setDraft();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const descLeft = () => MAX_DESCRIPTION - current().description.length;

  return (
    <Show when={config() !== undefined} fallback={<Muted><Trans>Loading…</Trans></Muted>}>
      <Layout>
        <Editor>
          <p class="intro">
            <Trans>
              Greet new members with a short message and point them to the right channels. They see it once, the first time they open the server.
            </Trans>
          </p>

          <Card>
            <label class="switch-row">
              <span>
                <strong><Trans>Enable welcome screen</Trans></strong>
                <small><Trans>Shown to people who joined in the last 7 days.</Trans></small>
              </span>
              <Switch>
                <input
                  type="checkbox"
                  checked={current().enabled}
                  onChange={(e) => edit({ enabled: e.currentTarget.checked })}
                />
                <span class="track" />
              </Switch>
            </label>
          </Card>

          <Section>
            <h3><Trans>Server description</Trans></h3>
            <TextArea data-low={descLeft() < 20 ? "" : undefined}>
              <textarea
                rows={3}
                value={current().description}
                maxLength={MAX_DESCRIPTION}
                placeholder={t`What is this server about? What should new members do first?`}
                onInput={(e) => edit({ description: e.currentTarget.value })}
              />
              <span class="left">{descLeft()}</span>
            </TextArea>
          </Section>

          <Section>
            <h3>
              <Trans>Suggested channels</Trans>
              <span class="count">{current().channels.length}/{MAX_CHANNELS}</span>
            </h3>
            <small><Trans>Pick up to 5 channels and say what each one is for. Use an emoji to make them easy to spot.</Trans></small>

            <Rows>
              <Index each={current().channels}>
                {(item, i) => (
                  <Row>
                    <input
                      class="emoji"
                      value={item().emoji}
                      maxLength={8}
                      aria-label={t`Emoji`}
                      onInput={(e) => editChannel(i, { emoji: e.currentTarget.value })}
                    />
                    <div class="fields">
                      <Dropdown
                        width="100%"
                        label={t`Channel`}
                        value={item().channel}
                        options={textChannels().map((c) => ({
                          value: c.id,
                          label: c.name,
                          icon: "tag",
                          disabled: c.id !== item().channel && current().channels.some((w) => w.channel === c.id),
                        }))}
                        onChange={(v) => editChannel(i, { channel: v })}
                      />
                      <input
                        value={item().text}
                        maxLength={MAX_TEXT}
                        placeholder={t`What happens in this channel?`}
                        onInput={(e) => editChannel(i, { text: e.currentTarget.value })}
                      />
                    </div>
                    <div class="tools">
                      <button disabled={i === 0} title={t`Move up`} onClick={() => move(i, -1)}>
                        <Symbol size={18}>arrow_upward</Symbol>
                      </button>
                      <button disabled={i === current().channels.length - 1} title={t`Move down`} onClick={() => move(i, 1)}>
                        <Symbol size={18}>arrow_downward</Symbol>
                      </button>
                      <button
                        class="danger"
                        title={t`Remove`}
                        onClick={() => edit({ channels: current().channels.filter((_, j) => j !== i) })}
                      >
                        <Symbol size={18}>close</Symbol>
                      </button>
                    </div>
                  </Row>
                )}
              </Index>
              <Show when={current().channels.length < MAX_CHANNELS && unused().length}>
                <AddButton onClick={addChannel}>
                  <Symbol size={18}>add</Symbol>
                  <Trans>Add a channel</Trans>
                </AddButton>
              </Show>
            </Rows>
          </Section>
          <Section>
            <h3>
              <Trans>Pick your roles</Trans>
              <span class="count">{(current().roles ?? []).length}/{MAX_ROLES}</span>
            </h3>
            <small><Trans>Let members choose roles for themselves, like game or region. Roles with moderation powers can't be offered.</Trans></small>

            <Rows>
              <Index each={current().roles ?? []}>
                {(item, i) => (
                  <Row>
                    <input
                      class="emoji"
                      value={item().emoji}
                      maxLength={8}
                      aria-label={t`Emoji`}
                      onInput={(e) => editRole(i, { emoji: e.currentTarget.value })}
                    />
                    <div class="fields">
                      <Dropdown
                        width="100%"
                        label={t`Role`}
                        value={item().role}
                        options={pickable().map((r) => ({
                          value: r.id,
                          label: r.name,
                          icon: "badge",
                          disabled: r.id !== item().role && (current().roles ?? []).some((w) => w.role === r.id),
                        }))}
                        onChange={(v) => editRole(i, { role: v })}
                      />
                      <input
                        value={item().text}
                        maxLength={MAX_TEXT}
                        placeholder={t`What is this role for?`}
                        onInput={(e) => editRole(i, { text: e.currentTarget.value })}
                      />
                    </div>
                    <div class="tools">
                      <button
                        class="danger"
                        title={t`Remove`}
                        onClick={() => edit({ roles: (current().roles ?? []).filter((_, j) => j !== i) })}
                      >
                        <Symbol size={18}>close</Symbol>
                      </button>
                    </div>
                  </Row>
                )}
              </Index>
              <Show when={(current().roles ?? []).length < MAX_ROLES && unusedRoles().length}>
                <AddButton
                  onClick={() =>
                    edit({ roles: [...(current().roles ?? []), { role: unusedRoles()[0].id, emoji: "⭐", text: "" }] })
                  }
                >
                  <Symbol size={18}>add</Symbol>
                  <Trans>Add a role</Trans>
                </AddButton>
              </Show>
            </Rows>
          </Section>
        </Editor>

        <PreviewCol>
          <Preview data-off={current().enabled ? undefined : ""}>
            <WelcomeCard server={props.server} welcome={current()} />
          </Preview>
          <Muted><Trans>Preview</Trans></Muted>
        </PreviewCol>

        <Show when={dirty() || error()}>
          <SaveBar>
            <span>
              <Show when={error()} fallback={<Trans>Careful, you have unsaved changes!</Trans>}>
                <span class="err">{error()}</span>
              </Show>
            </span>
            <button class="reset" onClick={() => { setDraft(); setError(); }}>
              <Trans>Reset</Trans>
            </button>
            <button class="save" disabled={busy() || !dirty()} onClick={save}>
              <Trans>Save changes</Trans>
            </button>
          </SaveBar>
        </Show>
      </Layout>
    </Show>
  );
}

const fieldBase = {
  border: "none",
  outline: "none",
  font: "inherit",
  fontSize: "14px",
  color: "var(--md-sys-color-on-surface)",
  background: "var(--md-sys-color-surface-container-high)",
  borderRadius: "10px",
  boxShadow: "inset 0 0 0 1.5px transparent",
  transition: "box-shadow 0.15s",
  _focus: { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
} as const;

const TextArea = styled("label", {
  base: {
    position: "relative",
    display: "block",
    "& textarea": {
      ...fieldBase,
      display: "block",
      width: "100%",
      minHeight: "84px",
      padding: "10px 12px 22px",
      resize: "vertical",
      lineHeight: 1.45,
    },
    "& .left": {
      position: "absolute",
      right: "10px",
      bottom: "6px",
      fontSize: "11px",
      fontVariantNumeric: "tabular-nums",
      color: "var(--md-sys-color-outline)",
    },
    "&[data-low] .left": { color: "var(--md-sys-color-error)" },
  },
});

const Rows = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    animation: "gangioFadeUp 0.2s ease-out both",
    "& .emoji": {
      ...fieldBase,
      width: "44px",
      height: "44px",
      flexShrink: 0,
      textAlign: "center",
      fontSize: "20px",
    },
    "& .fields": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "6px" },
    "& select, & .fields input": { ...fieldBase, height: "34px", padding: "0 10px", width: "100%" },
    "& select": { cursor: "pointer", fontWeight: 600 },
    "& .tools": { display: "flex", flexDirection: "column", gap: "2px" },
    "& .tools button": {
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "22px",
      border: "none",
      borderRadius: "6px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      _disabled: { opacity: 0.3, cursor: "default", background: "transparent" },
    },
    "& .tools .danger": { _hover: { color: "var(--md-sys-color-error)" } },
  },
});

const AddButton = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    height: "44px",
    border: "1.5px dashed color-mix(in srgb, var(--md-sys-color-on-surface) 18%, transparent)",
    borderRadius: "14px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "14px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface-variant)",
    background: "transparent",
    transition: "border-color 0.15s, color 0.15s",
    _hover: { borderColor: "var(--md-sys-color-primary)", color: "var(--md-sys-color-primary)" },
  },
});

const Preview = styled("div", {
  base: {
    width: "100%",
    transition: "opacity 0.2s",
    "&[data-off]": { opacity: 0.45 },
    "& > div": { width: "100%" },
  },
});
