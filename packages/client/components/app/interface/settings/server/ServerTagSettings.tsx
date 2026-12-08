import { For, Show, createMemo, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { TagPill } from "@revolt/app/interface/ServerTag";
import { useClient } from "@revolt/client";
import {
  TAG_COLORS,
  saveServerTag,
  serverTagConfig,
  tagIconURL,
} from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Avatar, NameGlow } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useSettingsNavigation } from "../Settings";

import { ServerSettingsProps } from "../ServerSettings";

export const BOOST_BADGE = "/assets/web/boosted.webp";
const ICON_SIZE = 64;

interface Draft {
  tag: string;
  badge: string;
  color: string | null;
  enabled: boolean;
  /** Newly picked icon (PNG data URL), not saved yet */
  icon?: string;
}

/**
 * Server tag: name, badge, colour and a live preview
 */
export function ServerTagSettings(props: ServerSettingsProps) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const { navigate } = useSettingsNavigation();
  const token = () => state.auth.getSession()?.token;

  const [config, { mutate }] = createResource(() =>
    serverTagConfig(token(), props.server.id).catch(() => null),
  );

  const saved = (): Draft => {
    const c = config();
    return {
      tag: c?.tag ?? "",
      badge: c?.badge ?? "server",
      color: c?.color ?? null,
      enabled: c ? c.enabled || !c.tag : true,
    };
  };
  const [draft, setDraft] = createSignal<Draft>();
  const current = () => draft() ?? saved();
  const edit = (patch: Partial<Draft>) => setDraft({ ...current(), ...patch });

  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  const locked = () => (config()?.level ?? 0) < (config()?.unlock ?? 2);
  const canManage = () => props.server.havePermission("ManageServer");
  const dirty = () => {
    const d = draft();
    if (!d) return false;
    const s = saved();
    return !!d.icon || d.tag !== s.tag || d.badge !== s.badge || d.color !== s.color || d.enabled !== s.enabled;
  };
  const valid = () => /^[A-Z0-9]{2,4}$/.test(current().tag);

  async function save() {
    setBusy(true);
    setError();
    try {
      const d = current();
      const r = await saveServerTag(token(), props.server.id, {
        tag: d.tag,
        badge: d.badge,
        color: d.color,
        enabled: d.enabled,
        icon: d.icon,
      });
      mutate((c) => (c ? { ...c, ...r } : c));
      setDraft();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    setError();
    try {
      await saveServerTag(token(), props.server.id, { remove: true });
      mutate((c) => (c ? { ...c, tag: null, badge: "server", color: null, enabled: false, v: null, wearers: 0 } : c));
      setDraft();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  /** Shrink an uploaded image to a crisp square PNG */
  function pickIcon(file?: File) {
    if (!file) return;
    setError();
    if (!file.type.startsWith("image/")) return setError(t`Pick an image file`);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = ICON_SIZE;
      const ctx = canvas.getContext("2d")!;
      const scale = Math.min(ICON_SIZE / img.width, ICON_SIZE / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      // keep pixel art sharp when scaling up small icons
      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(img, (ICON_SIZE - w) / 2, (ICON_SIZE - h) / 2, w, h);
      URL.revokeObjectURL(url);
      edit({ badge: "custom", icon: canvas.toDataURL("image/png") });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError(t`That image couldn't be read`);
    };
    img.src = url;
  }

  /** What the pill looks like right now */
  const pill = () => ({
    tag: current().tag || "TAG",
    icon: props.server.icon?.id ?? null,
    badge: current().badge,
    color: current().color,
    v: config()?.v ?? null,
  });
  const customSrc = () =>
    current().icon ?? (config()?.v ? tagIconURL(props.server.id, config()!.v) : undefined);

  /** A couple of real members for the preview chat */
  const others = createMemo(() =>
    client()
      .serverMembers.filter((m) => m.id.server === props.server.id && m.id.user !== client().user?.id && !m.user?.bot)
      .slice(0, 2),
  );
  const me = () => client().user;

  const wearersText = () => {
    const n = config()?.wearers ?? 0;
    return n === 1 ? t`1 member wears this tag` : t`${n} members wear this tag`;
  };

  return (
    <Show when={config() !== undefined} fallback={<Muted><Trans>Loading…</Trans></Muted>}>
      <Layout>
        <Editor>
          <p class="intro">
            <Trans>
              Give your members a short tag to show next to their name. It appears in chat, the member list and on profiles.
            </Trans>
          </p>

          <Show when={locked()}>
            <UnlockButton onClick={() => navigate("boost")}>
              <img src={BOOST_BADGE} alt="" draggable={false} />
              <Trans>Unlock with Boosting</Trans>
              <span class="lvl">LVL {config()?.unlock ?? 2}</span>
            </UnlockButton>
          </Show>

          <Fields data-locked={locked() || !canManage() ? "" : undefined}>
            <Card>
              <label class="switch-row">
                <span>
                  <strong><Trans>Enable server tag</Trans></strong>
                  <Show when={config()?.tag}>
                    <small>{wearersText()}</small>
                  </Show>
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
              <h3><Trans>Choose name</Trans></h3>
              <div class="name-row">
                <NameBox>
                  <TagPill server={props.server.id} tag={pill()} preview={current().icon} size="md" />
                  <input
                    value={current().tag}
                    placeholder="GANG"
                    maxLength={4}
                    aria-label={t`Tag`}
                    onInput={(e) => edit({ tag: e.currentTarget.value.toUpperCase().replace(/[^A-Z0-9]/g, "") })}
                  />
                </NameBox>
                <small><Trans>2 to 4 letters or numbers.</Trans></small>
              </div>
            </Section>

            <Section>
              <h3><Trans>Choose badge</Trans></h3>
              <Grid>
                <Tile
                  data-active={current().badge === "server" ? "" : undefined}
                  title={t`Server icon`}
                  onClick={() => edit({ badge: "server" })}
                >
                  <Avatar size={26} shape="rounded-square" src={props.server.iconURL} fallback={props.server.name} />
                </Tile>
                <For each={config()?.symbols ?? []}>
                  {(name) => (
                    <Tile
                      data-active={current().badge === `sym:${name}` ? "" : undefined}
                      style={{ color: current().color ?? "var(--md-sys-color-primary)" }}
                      onClick={() => edit({ badge: `sym:${name}` })}
                    >
                      <Symbol size={24} fill>{name}</Symbol>
                    </Tile>
                  )}
                </For>
                <UploadTile
                  data-active={current().badge === "custom" ? "" : undefined}
                  title={t`Upload your own`}
                  onClick={() => customSrc() && edit({ badge: "custom" })}
                >
                  <Show when={customSrc()} fallback={<Symbol size={22}>add_photo_alternate</Symbol>}>
                    <img class="custom" src={customSrc()} alt="" />
                  </Show>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    onChange={(e) => {
                      pickIcon(e.currentTarget.files?.[0]);
                      e.currentTarget.value = "";
                    }}
                  />
                </UploadTile>
              </Grid>
              <small>
                <Trans>Upload any square image (PNG, JPG, WebP or GIF). We shrink it to 64×64, so simple shapes and pixel art look best.</Trans>
              </small>
            </Section>

            <Section>
              <h3><Trans>Choose colour</Trans></h3>
              <Swatches>
                <Swatch
                  data-active={!current().color ? "" : undefined}
                  title={t`No colour`}
                  onClick={() => edit({ color: null })}
                >
                  <Symbol size={18}>block</Symbol>
                </Swatch>
                <For each={TAG_COLORS}>
                  {(c) => (
                    <Swatch
                      data-active={current().color === c ? "" : undefined}
                      style={{ "--c": c }}
                      onClick={() => edit({ color: c })}
                    >
                      <Show when={current().badge.startsWith("sym:")} fallback={<i />}>
                        <Symbol size={20} fill>{current().badge.slice(4)}</Symbol>
                      </Show>
                    </Swatch>
                  )}
                </For>
              </Swatches>
            </Section>

            <Show when={config()?.tag && canManage()}>
              <button class="remove" disabled={busy()} onClick={remove}>
                <Symbol size={16}>delete</Symbol>
                <Trans>Remove tag</Trans>
              </button>
            </Show>
          </Fields>
        </Editor>

        <PreviewCol>
          <Chat>
            <For each={others()}>
              {(m) => (
                <div class="msg dim">
                  <Avatar size={36} src={m.user?.animatedAvatarURL} fallback={m.user?.displayName} />
                  <div>
                    <span class="who">{m.nickname ?? m.user?.displayName}</span>
                    <span class="text">
                      <Show when={others()[0] === m} fallback={<Trans>where do I get that?</Trans>}>
                        <Trans>new tag just dropped</Trans>
                      </Show>
                    </span>
                  </div>
                </div>
              )}
            </For>
            <div class="msg">
              <Avatar size={36} src={me()?.animatedAvatarURL} fallback={me()?.displayName} />
              <div>
                <span class="who">
                  <NameGlow userId={me()?.id}>{me()?.displayName}</NameGlow>
                  <TagPill server={props.server.id} tag={pill()} preview={current().icon} />
                </span>
                <span class="text"><Trans>repping the tag 😎</Trans></span>
              </div>
            </div>
          </Chat>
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
            <button class="save" disabled={busy() || !valid() || !dirty() || locked()} onClick={save}>
              <Trans>Save changes</Trans>
            </button>
          </SaveBar>
        </Show>
      </Layout>
    </Show>
  );
}

export const Layout = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 300px",
    gap: "28px",
    alignItems: "start",
    paddingBottom: "80px",
    color: "var(--md-sys-color-on-surface)",
    "@media (max-width: 900px)": { gridTemplateColumns: "1fr" },
  },
});

export const Editor = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "22px",
    minWidth: 0,
    "& .intro": { margin: 0, fontSize: "14px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

export const Fields = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "24px",
    transition: "opacity 0.2s, filter 0.2s",
    "&[data-locked]": { opacity: 0.4, filter: "saturate(0.4)", pointerEvents: "none", userSelect: "none" },
    "& .remove": {
      alignSelf: "flex-start",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "8px 12px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-error)",
      background: "color-mix(in srgb, var(--md-sys-color-error) 10%, transparent)",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-error) 16%, transparent)" },
    },
  },
});

export const UnlockButton = styled("button", {
  base: {
    alignSelf: "flex-start",
    display: "inline-flex",
    alignItems: "center",
    gap: "10px",
    height: "44px",
    padding: "0 8px 0 12px",
    border: "none",
    borderRadius: "14px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "15px",
    fontWeight: 700,
    color: "#062b22",
    background: "#fff",
    boxShadow: "0 0 0 1px rgba(52, 211, 153, 0.4), 0 8px 26px -6px rgba(52, 211, 153, 0.7), 0 0 22px rgba(52, 211, 153, 0.3)",
    transition: "transform 0.15s cubic-bezier(.34,1.56,.64,1), box-shadow 0.2s",
    _hover: {
      transform: "translateY(-1px)",
      boxShadow: "0 0 0 1px rgba(52, 211, 153, 0.6), 0 10px 32px -6px rgba(52, 211, 153, 0.9), 0 0 30px rgba(52, 211, 153, 0.4)",
    },
    _active: { transform: "scale(0.97)" },
    "& img": { width: "24px", height: "24px" },
    "& .lvl": {
      padding: "4px 8px",
      borderRadius: "8px",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.05em",
      color: "#ecfdf5",
      background: "#065f46",
    },
  },
});

export const Card = styled("div", {
  base: {
    padding: "14px 16px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    "& .switch-row": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", cursor: "pointer" },
    "& .switch-row > span": { display: "flex", flexDirection: "column", gap: "2px" },
    "& strong": { fontSize: "15px" },
    "& small": { fontSize: "12px", color: "var(--md-sys-color-outline)" },
  },
});

export const Switch = styled("span", {
  base: {
    position: "relative",
    flexShrink: 0,
    "& input": { position: "absolute", opacity: 0, pointerEvents: "none" },
    "& .track": {
      display: "block",
      width: "40px",
      height: "22px",
      borderRadius: "999px",
      background: "var(--md-sys-color-surface-container-highest)",
      transition: "background 0.2s",
    },
    "& .track::after": {
      content: '""',
      position: "absolute",
      top: "3px",
      left: "3px",
      width: "16px",
      height: "16px",
      borderRadius: "50%",
      background: "#fff",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1)",
    },
    "& input:checked + .track": { background: "#10b981" },
    "& input:checked + .track::after": { transform: "translateX(18px)" },
    "& input:focus-visible + .track": { outline: "2px solid #10b981", outlineOffset: "2px" },
  },
});

export const Section = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    "& > h3": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      margin: 0,
      fontSize: "11px",
      fontWeight: 800,
      textTransform: "uppercase",
      letterSpacing: "0.09em",
      color: "var(--md-sys-color-outline)",
    },
    "& > h3 .count": { fontVariantNumeric: "tabular-nums", color: "var(--md-sys-color-on-surface-variant)" },
    "& small": { fontSize: "12px", lineHeight: 1.45, color: "var(--md-sys-color-outline)" },
    "& .name-row": { display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" },
  },
});

const NameBox = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    width: "260px",
    padding: "10px 12px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1.5px transparent",
    transition: "box-shadow 0.15s",
    _focusWithin: { boxShadow: "inset 0 0 0 1.5px #10b981" },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "16px",
      fontWeight: 700,
      letterSpacing: "0.12em",
      color: "inherit",
    },
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, 52px)",
    gap: "8px",
  },
});

const tileBase = {
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: "52px",
    height: "52px",
    border: "none",
    borderRadius: "14px",
    cursor: "pointer",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 2px transparent",
    transition: "transform 0.12s, box-shadow 0.15s, background 0.15s",
    _hover: { transform: "translateY(-1px)", background: "var(--md-sys-color-surface-container-highest)" },
    "&[data-active]": {
      background: "color-mix(in srgb, #10b981 14%, var(--md-sys-color-surface-container-high))",
      boxShadow: "inset 0 0 0 2px #10b981",
    },
    "& img.custom": { width: "28px", height: "28px", objectFit: "contain" },
    "& input": { position: "absolute", inset: 0, opacity: 0, cursor: "pointer" },
} as const;

const Tile = styled("button", { base: tileBase });
const UploadTile = styled("label", { base: tileBase });

const Swatches = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "8px" },
});

const Swatch = styled("button", {
  base: {
    "--c": "var(--md-sys-color-outline)",
    display: "grid",
    placeItems: "center",
    width: "44px",
    height: "44px",
    border: "none",
    borderRadius: "12px",
    cursor: "pointer",
    color: "var(--c)",
    background: "color-mix(in srgb, var(--c) 14%, var(--md-sys-color-surface-container-high))",
    boxShadow: "inset 0 0 0 2px transparent",
    transition: "transform 0.12s, box-shadow 0.15s",
    _hover: { transform: "translateY(-1px)" },
    "&[data-active]": { boxShadow: "inset 0 0 0 2px var(--c), 0 0 14px -4px var(--c)" },
    "& i": { width: "18px", height: "18px", borderRadius: "50%", background: "var(--c)" },
  },
});

export const PreviewCol = styled("div", {
  base: {
    position: "sticky",
    top: "0",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    alignItems: "center",
  },
});

export const Chat = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    width: "100%",
    padding: "16px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .msg": { display: "flex", gap: "10px", alignItems: "flex-start" },
    "& .msg > div": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .msg.dim": { opacity: 0.4 },
    "& .who": { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "14px", fontWeight: 600 },
    "& .text": { fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

export const SaveBar = styled("div", {
  base: {
    position: "sticky",
    bottom: "12px",
    gridColumn: "1 / -1",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 10px 10px 16px",
    borderRadius: "14px",
    fontSize: "14px",
    fontWeight: 600,
    background: "var(--md-sys-color-surface-container-highest)",
    boxShadow: "0 12px 32px -12px rgba(0, 0, 0, 0.5)",
    animation: "gangioFadeUp 0.2s ease-out both",
    "& > span": { flex: 1 },
    "& .err": { color: "var(--md-sys-color-error)" },
    "& button": { height: "34px", padding: "0 14px", border: "none", borderRadius: "10px", cursor: "pointer", font: "inherit", fontWeight: 700 },
    "& .reset": { color: "var(--md-sys-color-on-surface)", background: "transparent", _hover: { textDecoration: "underline" } },
    "& .save": { color: "#fff", background: "#10b981", _hover: { filter: "brightness(1.08)" }, _disabled: { opacity: 0.5, cursor: "default" } },
  },
});

export const Muted = styled("div", {
  base: { fontSize: "12px", color: "var(--md-sys-color-outline)" },
});
