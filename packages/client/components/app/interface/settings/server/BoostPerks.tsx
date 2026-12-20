import { Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { BoostGoal } from "@revolt/app/interface/BoostGoal";
import {
  INVITE_BG_LEVEL,
  inviteBgURL,
  perksConfig,
  saveInviteBg,
  savePerks,
} from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useSettingsNavigation } from "../Settings";

import { ServerSettingsProps } from "../ServerSettings";
import { BOOST_BADGE, Card, Fields, Muted, Section, Switch, UnlockButton } from "./ServerTagSettings";

const BG_WIDTH = 1600;

/**
 * Boost perks: the boost goal bar and the invite background
 */
export function BoostPerks(props: ServerSettingsProps) {
  const { t } = useLingui();
  const state = useState();
  const { navigate } = useSettingsNavigation();
  const token = () => state.auth.getSession()?.token;

  const [config, { mutate }] = createResource(() =>
    perksConfig(token(), props.server.id).catch(() => null),
  );

  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  /** Picked image shown while it uploads */
  const [pending, setPending] = createSignal<string>();

  const level = () => config()?.level ?? 0;
  const bgLocked = () => level() < (config()?.invite_level ?? INVITE_BG_LEVEL);
  const bgSrc = () =>
    pending() ?? (config()?.invite_bg_v ? inviteBgURL(props.server.id, config()!.invite_bg_v) : undefined);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError();
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function toggleBar(on: boolean) {
    mutate((c) => (c ? { ...c, progress_bar: on } : c));
    run(async () => {
      try {
        await savePerks(token(), props.server.id, { progress_bar: on });
      } catch (e) {
        mutate((c) => (c ? { ...c, progress_bar: !on } : c));
        throw e;
      }
    });
  }

  /** Crop to 16:9, shrink and upload as JPEG */
  function pickBackground(file?: File) {
    if (!file) return;
    setError();
    if (!file.type.startsWith("image/")) return setError(t`Pick an image file`);
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      // cover a 16:9 frame, at most 1600 wide and never wider than the source
      const canvas = document.createElement("canvas");
      canvas.width = Math.min(BG_WIDTH, img.width);
      canvas.height = Math.round((canvas.width * 9) / 16);
      const ctx = canvas.getContext("2d")!;
      const cover = Math.max(canvas.width / img.width, canvas.height / img.height);
      const w = img.width * cover;
      const h = img.height * cover;
      ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      URL.revokeObjectURL(url);
      const data = canvas.toDataURL("image/jpeg", 0.85);
      setPending(data);
      run(async () => {
        try {
          const r = await saveInviteBg(token(), props.server.id, { image: data });
          mutate((c) => (c ? { ...c, invite_bg_v: r.invite_bg_v } : c));
        } finally {
          setPending();
        }
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError(t`That image couldn't be read`);
    };
    img.src = url;
  }

  function removeBackground() {
    run(async () => {
      await saveInviteBg(token(), props.server.id, { remove: true });
      mutate((c) => (c ? { ...c, invite_bg_v: null } : c));
    });
  }

  return (
    <Show when={config() !== undefined} fallback={<Muted><Trans>Loading…</Trans></Muted>}>
      <Show when={config()} fallback={<Muted><Trans>Couldn't load boost perks.</Trans></Muted>}>
        {(c) => (
          <Page>
            <p class="intro">
              <Trans>Show off your boosts and make your server's invites stand out. Every perk here comes from boosting.</Trans>
            </p>

            <Show when={error()}>
              <ErrorLine>{error()}</ErrorLine>
            </Show>

            {/* Boost goal bar */}
            <Section>
              <h3><Trans>Boost goal bar</Trans></h3>
              <Card>
                <label class="switch-row">
                  <span>
                    <strong><Trans>Show boost goal bar</Trans></strong>
                    <small><Trans>Shows how close the server is to its next level, right under the server name.</Trans></small>
                  </span>
                  <Switch>
                    <input
                      type="checkbox"
                      checked={c().progress_bar}
                      disabled={busy()}
                      onChange={(e) => toggleBar(e.currentTarget.checked)}
                    />
                    <span class="track" />
                  </Switch>
                </label>
              </Card>
              <SidebarPreview data-off={c().progress_bar ? undefined : ""}>
                <div class="head">
                  <Avatar size={20} shape="rounded-square" src={props.server.iconURL} fallback={props.server.name} />
                  <span>{props.server.name}</span>
                  <Symbol size={18}>expand_more</Symbol>
                </div>
                <BoostGoal perks={c()} onClick={() => navigate("boost")} />
                <div class="ch"><Symbol size={16}>tag</Symbol><i /></div>
                <div class="ch"><Symbol size={16}>tag</Symbol><i style={{ width: "46%" }} /></div>
              </SidebarPreview>
            </Section>

            {/* Invite background */}
            <Section>
              <h3>
                <Trans>Invite background</Trans>
                <Show when={bgLocked()}>
                  <span class="lvl">LVL {c().invite_level}</span>
                </Show>
              </h3>
              <small>
                <Trans>This image appears on your invite page and in shared link previews. Choose a wide image for a 16:9 crop.</Trans>
              </small>

              <Show when={bgLocked()}>
                <UnlockButton onClick={() => navigate("boost")}>
                  <img src={BOOST_BADGE} alt="" draggable={false} />
                  <Trans>Unlock with Boosting</Trans>
                  <span class="lvl">LVL {c().invite_level}</span>
                </UnlockButton>
              </Show>

              <Fields data-locked={bgLocked() ? "" : undefined}>
                <InvitePreview style={bgSrc() ? { "--bg": `url('${bgSrc()}')` } : undefined} data-empty={bgSrc() ? undefined : ""}>
                  <div class="card">
                    <Avatar size={40} shape="rounded-square" src={props.server.iconURL} fallback={props.server.name} />
                    <div class="meta">
                      <strong>{props.server.name}</strong>
                      <span><i /><Trans>You've been invited to join</Trans></span>
                    </div>
                    <span class="join"><Trans>Join</Trans></span>
                  </div>
                  <Show when={busy() && pending()}>
                    <div class="uploading"><Trans>Uploading…</Trans></div>
                  </Show>
                </InvitePreview>
                <div class="actions">
                  <UploadButton data-busy={busy() ? "" : undefined}>
                    <Symbol size={18}>add_photo_alternate</Symbol>
                    <Show when={c().invite_bg_v} fallback={<Trans>Upload image</Trans>}>
                      <Trans>Change image</Trans>
                    </Show>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={busy()}
                      onChange={(e) => {
                        pickBackground(e.currentTarget.files?.[0]);
                        e.currentTarget.value = "";
                      }}
                    />
                  </UploadButton>
                  <Show when={c().invite_bg_v}>
                    <button class="remove" disabled={busy()} onClick={removeBackground}>
                      <Symbol size={16}>delete</Symbol>
                      <Trans>Remove</Trans>
                    </button>
                  </Show>
                </div>
              </Fields>
            </Section>

            {/* Where the other perks live */}
            <Section>
              <h3><Trans>More perks</Trans></h3>
              <Links>
                <button onClick={() => navigate("tag")}>
                  <Symbol size={20}>sell</Symbol>
                  <span>
                    <strong><Trans>Server tag</Trans></strong>
                    <small><Trans>A tag members can wear next to their name</Trans></small>
                  </span>
                  <Symbol size={18}>chevron_right</Symbol>
                </button>
                <button onClick={() => navigate("boost")}>
                  <Symbol size={20}>link</Symbol>
                  <span>
                    <strong><Trans>Custom invite link</Trans></strong>
                    <small><Trans>Set it up on the Server Boost page</Trans></small>
                  </span>
                  <Symbol size={18}>chevron_right</Symbol>
                </button>
              </Links>
            </Section>
          </Page>
        )}
      </Show>
    </Show>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "22px",
    minWidth: 0,
    "& .intro": { margin: 0, fontSize: "14px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    maxWidth: "620px",
    paddingBottom: "40px",
    color: "var(--md-sys-color-on-surface)",
    "& h3": { display: "flex", alignItems: "center", gap: "8px" },
    "& h3 .lvl": {
      padding: "2px 6px",
      borderRadius: "6px",
      fontSize: "10px",
      letterSpacing: "0.05em",
      color: "#ecfdf5",
      background: "#065f46",
    },
    "& .actions": { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" },
  },
});

const ErrorLine = styled("div", {
  base: {
    padding: "10px 14px",
    borderRadius: "12px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--md-sys-color-error)",
    background: "color-mix(in srgb, var(--md-sys-color-error) 10%, transparent)",
  },
});

const SidebarPreview = styled("div", {
  base: {
    width: "240px",
    paddingBottom: "8px",
    borderRadius: "14px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    transition: "opacity 0.2s",
    "&[data-off]": { opacity: 0.45 },
    "& .head": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "12px",
      fontSize: "14px",
      fontWeight: 700,
    },
    "& .head > span": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .ch": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      padding: "6px 12px",
      color: "var(--md-sys-color-outline)",
    },
    "& .ch i": {
      width: "60%",
      height: "8px",
      borderRadius: "999px",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});

const InvitePreview = styled("div", {
  base: {
    "--bg": "none",
    position: "relative",
    display: "grid",
    placeItems: "center",
    aspectRatio: "16 / 9",
    maxWidth: "520px",
    borderRadius: "16px",
    overflow: "hidden",
    background: "var(--bg) center / cover no-repeat, var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "&[data-empty]": {
      backgroundImage:
        "repeating-linear-gradient(45deg, transparent 0 12px, color-mix(in srgb, var(--md-sys-color-on-surface) 3%, transparent) 12px 24px)",
    },
    "& .card": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      width: "min(300px, 80%)",
      padding: "12px",
      borderRadius: "14px",
      background: "color-mix(in srgb, var(--md-sys-color-surface-container-high) 88%, transparent)",
      backdropFilter: "blur(10px)",
      boxShadow: "0 12px 32px -12px rgba(0, 0, 0, 0.6)",
    },
    "& .meta": { display: "flex", flexDirection: "column", gap: "2px", flex: 1, minWidth: 0 },
    "& .meta strong": { fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .meta span": {
      display: "flex",
      alignItems: "center",
      gap: "5px",
      fontSize: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .meta i": { width: "7px", height: "7px", borderRadius: "50%", background: "#10b981" },
    "& .join": {
      padding: "6px 12px",
      borderRadius: "10px",
      fontSize: "13px",
      fontWeight: 700,
      color: "#fff",
      background: "#10b981",
    },
    "& .uploading": {
      position: "absolute",
      bottom: "10px",
      right: "12px",
      padding: "4px 10px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 700,
      color: "#fff",
      background: "rgba(0, 0, 0, 0.55)",
    },
  },
});

const UploadButton = styled("label", {
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    height: "38px",
    padding: "0 14px",
    borderRadius: "12px",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: 700,
    color: "#fff",
    background: "#10b981",
    transition: "filter 0.15s",
    _hover: { filter: "brightness(1.08)" },
    "&[data-busy]": { opacity: 0.6, pointerEvents: "none" },
    "& input": { position: "absolute", inset: 0, opacity: 0, cursor: "pointer" },
  },
});

const Links = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    borderRadius: "14px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface-container)",
    "& button": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      padding: "12px 14px",
      border: "none",
      background: "transparent",
      cursor: "pointer",
      font: "inherit",
      textAlign: "start",
      color: "var(--md-sys-color-on-surface)",
      transition: "background 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& button + button": { borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)" },
    "& button > span": { flex: 1, display: "flex", flexDirection: "column", gap: "2px" },
    "& strong": { fontSize: "14px" },
    "& small": { fontSize: "12px", color: "var(--md-sys-color-outline)" },
  },
});
