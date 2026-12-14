import { For, Match, Show, Switch, createMemo, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useNavigate } from "@revolt/routing";
import { RequireConfirmedEmail } from "@revolt/app/interface/EmailConfirm";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

type Audience = "friends" | "community";

interface Template {
  id: string;
  icon: string;
  colour: string;
  name: string;
  blurb: string;
  /** extra text channels (a "General" one comes with every server) */
  text: string[];
  voice: string[];
}

/**
 * Create a server: pick a template, say who it's for, then name it.
 * Templates set up real starter channels and categories.
 */
export function CreateServerModal(
  props: DialogProps & Modals & { type: "create_server" },
) {
  const navigate = useNavigate();
  const { showError, openModal } = useModals();
  const { t } = useLingui();

  const templates = (): Template[] => [
    { id: "own", icon: "add_circle", colour: "#7c5cff", name: t`Create my own`, blurb: t`Start from scratch`, text: [], voice: [t`Lounge`] },
    { id: "gaming", icon: "sports_esports", colour: "#22c55e", name: t`Gaming`, blurb: t`Squad up and play together`, text: [t`clips-and-highlights`, t`looking-for-group`], voice: [t`Lobby`, t`Gaming`] },
    { id: "friends", icon: "favorite", colour: "#ec4899", name: t`Friends`, blurb: t`Hang out with your people`, text: [t`memes`, t`photos`], voice: [t`Lounge`, t`Gaming`] },
    { id: "study", icon: "menu_book", colour: "#0ea5e9", name: t`Study group`, blurb: t`Learn and stay on track`, text: [t`notes`, t`homework-help`, t`off-topic`], voice: [t`Study Room`, t`Lounge`] },
    { id: "school", icon: "school", colour: "#f59e0b", name: t`School club`, blurb: t`Plan, meet and organise`, text: [t`events`, t`ideas`], voice: [t`Meeting Room`] },
    { id: "creators", icon: "palette", colour: "#a855f7", name: t`Artists & creators`, blurb: t`Share work and get feedback`, text: [t`showcase`, t`feedback`, t`inspiration`], voice: [t`Studio`] },
    { id: "local", icon: "location_city", colour: "#14b8a6", name: t`Local community`, blurb: t`Your city, your neighbours`, text: [t`events`, t`recommendations`], voice: [t`Lounge`] },
  ];

  const [step, setStep] = createSignal<1 | 2 | 3>(1);
  const [template, setTemplate] = createSignal<Template>(templates()[0]);
  const [audience, setAudience] = createSignal<Audience>("friends");
  const [name, setName] = createSignal("");
  const [icon, setIcon] = createSignal<File>();
  const [busy, setBusy] = createSignal<string>();

  const iconUrl = createMemo(() => {
    const file = icon();
    if (!file) return;
    const url = URL.createObjectURL(file);
    onCleanup(() => URL.revokeObjectURL(url));
    return url;
  });

  /** Channels this server will start with */
  const plan = createMemo(() => {
    const tpl = template();
    const text = [...tpl.text];
    if (audience() === "community") text.unshift(t`rules`, t`announcements`);
    return { text, voice: tpl.voice };
  });

  function pickTemplate(tpl: Template) {
    setTemplate(tpl);
    const user = props.client.user?.displayName ?? props.client.user?.username ?? "";
    if (!name()) setName(t`${user}'s server`);
    setStep(2);
  }

  function pickIcon() {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.onchange = () => input.files?.[0] && setIcon(input.files[0]);
    input.click();
  }

  /**
   * The chat server only allows a few server changes every few seconds,
   * so wait and try again when it says we're going too fast
   */
  async function patiently<T>(run: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await run();
      } catch (error) {
        // the API library throws the response body: {"retry_after": ms} when limited
        let body: { retry_after?: number } | undefined;
        try {
          body = typeof error === "string" ? JSON.parse(error) : (error as typeof body);
        } catch {
          body = undefined;
        }
        const retryAfter = typeof body?.retry_after === "number" ? body.retry_after : undefined;
        if (retryAfter === undefined || attempt >= 6) throw error;
        const wait = Math.min(Math.max(retryAfter, 500), 11000);
        await new Promise((r) => setTimeout(r, wait + 250));
      }
    }
  }

  async function create() {
    const serverName = name().trim();
    if (!serverName || busy()) return;

    setBusy(t`Creating your server…`);
    let server: Awaited<ReturnType<typeof props.client.servers.createServer>>;
    try {
      server = await props.client.servers.createServer({ name: serverName });
    } catch (error) {
      setBusy();
      showError(error);
      return;
    }

    // the server exists now: whatever happens next, take them to it
    try {
      setBusy(t`Setting up channels…`);
      const textIds: string[] = [...server.channelIds];
      const voiceIds: string[] = [];
      for (const channel of plan().text) {
        const c = await patiently(() => server.createChannel({ type: "Text", name: channel }));
        textIds.push(c.id);
      }
      for (const channel of plan().voice) {
        const c = await patiently(() => server.createChannel({ type: "Voice", name: channel }));
        voiceIds.push(c.id);
      }

      const id = () => Math.random().toString(36).slice(2, 12).toUpperCase();
      const edit: Parameters<typeof server.edit>[0] = {
        categories: [
          { id: id(), title: t`Text Channels`, channels: textIds },
          ...(voiceIds.length ? [{ id: id(), title: t`Voice Channels`, channels: voiceIds }] : []),
        ],
      };

      const file = icon();
      if (file) {
        setBusy(t`Uploading your icon…`);
        edit.icon = await props.client.uploadFile("icons", file);
      }
      setBusy(t`Finishing up…`);
      await patiently(() => server.edit(edit));
    } catch (error) {
      // part of the setup didn't finish; the server is still there to fix up
      console.error("Server setup was not completed", error);
    }

    setTimeout(() => navigate(`/server/${server.id}`));
    props.onClose();
  }

  return (
    <Dialog show={props.show} onClose={busy() ? () => {} : props.onClose} padding={0} minWidth={540}>
      <Shell>
        <Steps>
          <For each={[1, 2, 3]}>{(n) => <i data-on={step() >= n ? "" : undefined} />}</For>
        </Steps>
        <button class="close" type="button" aria-label={t`Close`} disabled={!!busy()} onClick={props.onClose}>
          <Symbol size={20}>close</Symbol>
        </button>

        <RequireConfirmedEmail
          title={<Trans>Confirm your email</Trans>}
          description={<Trans>Confirm your email to create a server.</Trans>}
        >
        <Switch>
          {/* 1: template */}
          <Match when={step() === 1}>
            <Head>
              <h2>
                <Trans>Create your server</Trans>
              </h2>
              <p>
                <Trans>Your server is where you and your gang hang out. Pick a starting point and we'll set up the channels for you.</Trans>
              </p>
            </Head>
            <Grid>
              <For each={templates()}>
                {(tpl, i) => (
                  <button
                    type="button"
                    class="tpl"
                    data-wide={i() === 0 ? "" : undefined}
                    style={{ "--c": tpl.colour, "animation-delay": `${i() * 30}ms` }}
                    onClick={() => pickTemplate(tpl)}
                  >
                    <span class="ic">
                      <Symbol size={24}>{tpl.icon}</Symbol>
                    </span>
                    <span class="txt">
                      <b>{tpl.name}</b>
                      <small>{tpl.blurb}</small>
                    </span>
                    <span class="chev">
                      <Symbol size={20}>chevron_right</Symbol>
                    </span>
                  </button>
                )}
              </For>
            </Grid>
            <Foot>
              <span>
                <Trans>Have an invite already?</Trans>
              </span>
              <button
                type="button"
                class="ghost"
                onClick={() => {
                  props.onClose();
                  openModal({ type: "join_server", client: props.client });
                }}
              >
                <Trans>Join a server</Trans>
              </button>
            </Foot>
          </Match>

          {/* 2: audience */}
          <Match when={step() === 2}>
            <Head>
              <h2>
                <Trans>Who's it for?</Trans>
              </h2>
              <p>
                <Trans>This helps us set things up. Not sure? Pick friends, you can change everything later.</Trans>
              </p>
            </Head>
            <Choices>
              <button type="button" data-on={audience() === "friends" ? "" : undefined} onClick={() => setAudience("friends")}>
                <span class="ic" style={{ "--c": "#ec4899" }}>
                  <Symbol size={26}>group</Symbol>
                </span>
                <span class="txt">
                  <b>
                    <Trans>For me and my friends</Trans>
                  </b>
                  <small>
                    <Trans>A cosy place for a small group</Trans>
                  </small>
                </span>
              </button>
              <button type="button" data-on={audience() === "community" ? "" : undefined} onClick={() => setAudience("community")}>
                <span class="ic" style={{ "--c": "#0ea5e9" }}>
                  <Symbol size={26}>public</Symbol>
                </span>
                <span class="txt">
                  <b>
                    <Trans>For a club or community</Trans>
                  </b>
                  <small>
                    <Trans>Adds rules and announcements channels</Trans>
                  </small>
                </span>
              </button>
            </Choices>
            <Foot>
              <button type="button" class="ghost" onClick={() => setStep(1)}>
                <Trans>Back</Trans>
              </button>
              <button type="button" class="primary" onClick={() => setStep(3)}>
                <Trans>Next</Trans>
              </button>
            </Foot>
          </Match>

          {/* 3: name, icon and a preview */}
          <Match when={step() === 3}>
            <Head>
              <h2>
                <Trans>Make it yours</Trans>
              </h2>
              <p>
                <Trans>Give your server a name and an icon. You can change them any time.</Trans>
              </p>
            </Head>
            <Custom>
              <div class="left">
                <button type="button" class="upload" style={{ "--c": template().colour }} onClick={pickIcon} disabled={!!busy()}>
                  <Show
                    when={iconUrl()}
                    fallback={
                      <span class="empty">
                        <Symbol size={26}>add_a_photo</Symbol>
                        <small>
                          <Trans>Upload</Trans>
                        </small>
                      </span>
                    }
                  >
                    <img src={iconUrl()} alt="" />
                  </Show>
                  <span class="plus">
                    <Symbol size={16}>add</Symbol>
                  </span>
                </button>
                <label>
                  <span>
                    <Trans>Server name</Trans>
                  </span>
                  <input
                    value={name()}
                    maxLength={32}
                    disabled={!!busy()}
                    placeholder={t`My awesome server`}
                    onInput={(e) => setName(e.currentTarget.value)}
                    onKeyDown={(e) => e.key === "Enter" && create()}
                  />
                </label>
                <small class="legal">
                  <Trans>By creating a server, you agree to Gangio's Community Guidelines.</Trans>{" "}
                  <a href="/guidelines" target="_blank" rel="noreferrer">
                    <Trans>Read them</Trans>
                  </a>
                </small>
              </div>

              <Preview style={{ "--c": template().colour }}>
                <div class="top">
                  <span class="av">
                    <Show when={iconUrl()} fallback={(name().trim()[0] ?? "G").toUpperCase()}>
                      <img src={iconUrl()} alt="" />
                    </Show>
                  </span>
                  <b>{name().trim() || t`My awesome server`}</b>
                </div>
                <div class="cat">
                  <Trans>Text Channels</Trans>
                </div>
                <For each={[t`General`, ...plan().text].slice(0, 5)}>
                  {(c) => (
                    <div class="ch">
                      <Symbol size={16}>tag</Symbol>
                      {c}
                    </div>
                  )}
                </For>
                <Show when={plan().voice.length}>
                  <div class="cat">
                    <Trans>Voice Channels</Trans>
                  </div>
                  <For each={plan().voice}>
                    {(c) => (
                      <div class="ch">
                        <Symbol size={16}>volume_up</Symbol>
                        {c}
                      </div>
                    )}
                  </For>
                </Show>
              </Preview>
            </Custom>
            <Foot>
              <button type="button" class="ghost" disabled={!!busy()} onClick={() => setStep(2)}>
                <Trans>Back</Trans>
              </button>
              <button type="button" class="primary" disabled={!name().trim() || !!busy()} onClick={create}>
                <Show when={busy()} fallback={<Trans>Create server</Trans>}>
                  <span class="spin" />
                  {busy()}
                </Show>
              </button>
            </Foot>
          </Match>
        </Switch>
        </RequireConfirmedEmail>
      </Shell>
    </Dialog>
  );
}

const Shell = styled("div", {
  base: {
    position: "relative",
    width: "min(560px, calc(100vw - 32px))",
    maxHeight: "calc(100vh - 48px)",
    overflowY: "auto",
    scrollbarWidth: "thin",
    padding: "28px 28px 20px",
    color: "var(--md-sys-color-on-surface)",
    "& .close": {
      position: "absolute",
      top: "16px",
      right: "16px",
      width: "34px",
      height: "34px",
      display: "grid",
      placeItems: "center",
      border: "none",
      borderRadius: "999px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    },
  },
});

const Steps = styled("div", {
  base: {
    display: "flex",
    justifyContent: "center",
    gap: "6px",
    marginBottom: "18px",
    "& i": {
      width: "26px",
      height: "5px",
      borderRadius: "999px",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)",
      transition: "background 0.25s, width 0.25s",
    },
    "& i[data-on]": { width: "38px", background: "var(--md-sys-color-primary)" },
  },
});

const Head = styled("div", {
  base: {
    textAlign: "center",
    marginBottom: "20px",
    animation: "gangioFadeUp 0.25s ease-out both",
    "& h2": { margin: 0, fontSize: "24px", fontWeight: 900, letterSpacing: "-0.02em" },
    "& p": { margin: "8px auto 0", maxWidth: "420px", fontSize: "14px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const tile = {
  display: "flex",
  alignItems: "center",
  gap: "12px",
  width: "100%",
  padding: "12px",
  border: "none",
  borderRadius: "14px",
  cursor: "pointer",
  font: "inherit",
  textAlign: "left",
  color: "inherit",
  background: "var(--md-sys-color-surface-container-high)",
  boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
  transition: "transform 0.15s, box-shadow 0.15s, background 0.15s",
} as const;

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
    "& .tpl": {
      ...tile,
      animation: "gangioFadeUp 0.3s ease-out both",
      _hover: {
        transform: "translateY(-2px)",
        boxShadow: "inset 0 0 0 2px var(--c), 0 12px 24px -14px var(--c)",
      },
    },
    "& .tpl[data-wide]": { gridColumn: "1 / -1" },
    "& .ic": {
      flexShrink: 0,
      width: "44px",
      height: "44px",
      display: "grid",
      placeItems: "center",
      borderRadius: "12px",
      color: "#fff",
      background: "linear-gradient(135deg, var(--c), color-mix(in srgb, var(--c) 60%, #000))",
      boxShadow: "0 6px 16px -8px var(--c)",
    },
    "& .txt": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& .txt b": { fontSize: "15px", fontWeight: 800 },
    "& .txt small": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .chev": { color: "var(--md-sys-color-outline)", display: "grid" },
    "@media (max-width: 520px)": { gridTemplateColumns: "1fr" },
  },
});

const Choices = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    "& button": { ...tile, padding: "16px", animation: "gangioFadeUp 0.3s ease-out both" },
    "& button:hover": { background: "var(--md-sys-color-surface-container-highest)" },
    "& button[data-on]": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 10%, var(--md-sys-color-surface-container-high))",
    },
    "& .ic": {
      flexShrink: 0,
      width: "50px",
      height: "50px",
      display: "grid",
      placeItems: "center",
      borderRadius: "14px",
      color: "#fff",
      background: "linear-gradient(135deg, var(--c), color-mix(in srgb, var(--c) 60%, #000))",
    },
    "& .txt": { display: "flex", flexDirection: "column", gap: "2px" },
    "& .txt b": { fontSize: "15px", fontWeight: 800 },
    "& .txt small": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Custom = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 210px",
    gap: "18px",
    alignItems: "start",
    animation: "gangioFadeUp 0.3s ease-out both",
    "& .left": { display: "flex", flexDirection: "column", alignItems: "center", gap: "16px" },
    "& .upload": {
      position: "relative",
      width: "96px",
      height: "96px",
      padding: 0,
      border: "2px dashed color-mix(in srgb, var(--c) 70%, transparent)",
      borderRadius: "50%",
      cursor: "pointer",
      overflow: "visible",
      color: "var(--c)",
      background: "color-mix(in srgb, var(--c) 10%, transparent)",
      transition: "transform 0.15s",
      _hover: { transform: "scale(1.04)" },
    },
    "& .upload img": { width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%", display: "block" },
    "& .upload .empty": { display: "flex", flexDirection: "column", alignItems: "center", gap: "2px", fontWeight: 800 },
    "& .upload .empty small": { fontSize: "11px", textTransform: "uppercase", letterSpacing: "0.06em" },
    "& .upload .plus": {
      position: "absolute",
      top: "2px",
      right: "2px",
      width: "26px",
      height: "26px",
      display: "grid",
      placeItems: "center",
      borderRadius: "50%",
      color: "#fff",
      background: "var(--c)",
      boxShadow: "0 0 0 3px var(--md-sys-color-surface-container)",
    },
    "& label": { width: "100%", display: "flex", flexDirection: "column", gap: "6px" },
    "& label span": {
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& input": {
      height: "44px",
      padding: "0 14px",
      border: "none",
      outline: "none",
      borderRadius: "12px",
      font: "inherit",
      fontSize: "15px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      _focus: { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    },
    "& .legal": { fontSize: "12px", lineHeight: 1.5, color: "var(--md-sys-color-outline)", alignSelf: "flex-start" },
    "& .legal a": { color: "var(--md-sys-color-primary)", fontWeight: 700 },
    "@media (max-width: 520px)": { gridTemplateColumns: "1fr" },
  },
});

/** What the sidebar will look like */
const Preview = styled("div", {
  base: {
    padding: "12px",
    borderRadius: "16px",
    fontSize: "13px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .top": { display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" },
    "& .top b": { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 800 },
    "& .av": {
      flexShrink: 0,
      width: "34px",
      height: "34px",
      display: "grid",
      placeItems: "center",
      overflow: "hidden",
      borderRadius: "12px",
      fontWeight: 900,
      color: "#fff",
      background: "var(--c)",
    },
    "& .av img": { width: "100%", height: "100%", objectFit: "cover" },
    "& .cat": {
      margin: "10px 4px 4px",
      fontSize: "10px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
    },
    "& .ch": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      padding: "5px 6px",
      borderRadius: "8px",
      color: "var(--md-sys-color-on-surface-variant)",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    },
    "& .ch:first-of-type": { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)" },
  },
});

const Foot = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: "10px",
    marginTop: "22px",
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    "& > span": { flex: 1 },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "40px",
      padding: "0 18px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      _disabled: { opacity: 0.5, cursor: "default" },
    },
    "& .ghost": {
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    },
    "& .primary": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.08)" },
    },
    "& .spin": {
      width: "14px",
      height: "14px",
      borderRadius: "50%",
      border: "2px solid currentColor",
      borderTopColor: "transparent",
      animation: "spin 0.8s linear infinite",
    },
  },
});
