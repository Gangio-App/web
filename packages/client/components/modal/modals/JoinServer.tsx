import { Match, Show, Switch, createEffect, createSignal, on, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { PublicChannelInvite, ServerPublicInvite } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useNavigate } from "@revolt/routing";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

const RE_CODE = /(?:\/invite\/|\.gg\/|^)([A-Za-z0-9]{4,32})\/?$/;
const OFFICIAL_INVITE = "Testers";

/** "gangio.pro/invite/abc", "https://…/invite/abc" or "abc" → "abc" */
function codeFrom(text: string) {
  const match = RE_CODE.exec(text.trim());
  return match?.[1];
}

type Lookup =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "found"; invite: ServerPublicInvite }
  | { state: "invalid" };

/**
 * Join a server: paste a link, see the server, hop in
 */
export function JoinServerModal(props: DialogProps & Modals & { type: "join_server" }) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { openModal } = useModals();

  const [text, setText] = createSignal("");
  const [lookup, setLookup] = createSignal<Lookup>({ state: "idle" });
  const [joining, setJoining] = createSignal(false);
  const [error, setError] = createSignal<string>();

  let seq = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));

  async function find(code: string) {
    const mine = ++seq;
    setLookup({ state: "loading" });
    try {
      const data = await props.client.api.get(`/invites/${code as ""}`);
      const invite = PublicChannelInvite.from(props.client, data);
      if (mine !== seq) return;
      setLookup(invite instanceof ServerPublicInvite ? { state: "found", invite } : { state: "invalid" });
    } catch {
      if (mine === seq) setLookup({ state: "invalid" });
    }
  }

  createEffect(
    on(text, (value) => {
      clearTimeout(timer);
      setError(undefined);
      const code = codeFrom(value);
      if (!value.trim()) {
        seq++;
        return setLookup({ state: "idle" });
      }
      if (!code) {
        seq++;
        return setLookup({ state: "invalid" });
      }
      timer = setTimeout(() => find(code), 350);
    }),
  );

  const found = () => {
    const l = lookup();
    return l.state === "found" ? l.invite : undefined;
  };
  const already = () => !!found()?.server;

  async function join() {
    const invite = found();
    if (!invite || joining()) return;
    setJoining(true);
    setError(undefined);
    try {
      const server = await invite.join();
      props.onClose();
      navigate(`/server/${server.id}`);
    } catch (e) {
      setError(
        String(e).includes("Banned")
          ? t`You can't join this server.`
          : t`Couldn't join this server. Try again in a moment.`,
      );
    } finally {
      setJoining(false);
    }
  }

  const members = (n: number) => {
    const count = n.toLocaleString();
    return n === 1 ? t`${count} member` : t`${count} members`;
  };

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={480}>
      <Shell>
        <button class="close" type="button" aria-label={t`Close`} onClick={props.onClose}>
          <Symbol size={20}>close</Symbol>
        </button>

        <Head>
          <span class="badge">
            <Symbol size={28}>travel_explore</Symbol>
          </span>
          <h2>
            <Trans>Join a server</Trans>
          </h2>
          <p>
            <Trans>Paste an invite link from a friend to see the server before you join.</Trans>
          </p>
        </Head>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            join();
          }}
        >
          <Field data-state={lookup().state}>
            <Symbol size={20}>link</Symbol>
            <input
              autofocus
              value={text()}
              onInput={(e) => setText(e.currentTarget.value)}
              placeholder={`${location.host}/invite/${OFFICIAL_INVITE}`}
              spellcheck={false}
              autocomplete="off"
            />
            <Show when={lookup().state === "loading"}>
              <i class="spin" />
            </Show>
            <Show when={lookup().state === "found"}>
              <Symbol size={20} fill>
                check_circle
              </Symbol>
            </Show>
          </Field>
          <Hint>
            <Switch fallback={(() => { const example = `${location.host}/invite/${OFFICIAL_INVITE}`; return t`Invites look like ${example} or just the code.`; })()}>
              <Match when={lookup().state === "invalid"}>
                <span class="bad">
                  <Trans>That invite doesn't exist or has expired.</Trans>
                </span>
              </Match>
            </Switch>
          </Hint>

          <Show when={found()}>
            {(invite) => (
              <Card>
                <div
                  class="banner"
                  style={{
                    "background-image": invite().serverBanner
                      ? `url('${invite().serverBanner!.createFileURL()}')`
                      : undefined,
                  }}
                />
                <div class="body">
                  <div class="icon">
                    <Show when={invite().serverIcon} fallback={<span>{invite().serverName.slice(0, 1).toUpperCase()}</span>}>
                      <img src={invite().serverIcon!.createFileURL()} alt="" />
                    </Show>
                  </div>
                  <div class="txt">
                    <strong>{invite().serverName}</strong>
                    <span>
                      <i class="dot" />
                      {members(invite().memberCount)}
                    </span>
                  </div>
                </div>
                <div class="from">
                  <Show when={invite().userAvatar}>
                    <img src={invite().userAvatar!.createFileURL()} alt="" />
                  </Show>
                  <span>
                    {(() => {
                      const name = invite().userName;
                      const channel = invite().channelName;
                      return t`${name} invited you to #${channel}`;
                    })()}
                  </span>
                </div>
              </Card>
            )}
          </Show>

          <Show when={error()}>
            <Hint>
              <span class="bad">{error()}</span>
            </Hint>
          </Show>

          <Foot>
            <button
              type="button"
              class="ghost"
              onClick={() => {
                props.onClose();
                openModal({ type: "create_server", client: props.client });
              }}
            >
              <Symbol size={18}>add</Symbol>
              <Trans>Create my own</Trans>
            </button>
            <span />
            <button type="submit" class="primary" disabled={!found() || joining()}>
              <Show when={joining()} fallback={<Symbol size={18}>{already() ? "arrow_forward" : "login"}</Symbol>}>
                <i class="spin" />
              </Show>
              {already() ? <Trans>Open server</Trans> : <Trans>Join server</Trans>}
            </button>
          </Foot>
        </form>
      </Shell>
    </Dialog>
  );
}

const Shell = styled("div", {
  base: {
    position: "relative",
    width: "min(480px, calc(100vw - 32px))",
    padding: "28px 26px 20px",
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
    "& .spin": {
      width: "16px",
      height: "16px",
      flexShrink: 0,
      borderRadius: "50%",
      border: "2px solid currentColor",
      borderTopColor: "transparent",
      animation: "spin 0.8s linear infinite",
    },
  },
});

const Head = styled("div", {
  base: {
    textAlign: "center",
    marginBottom: "20px",
    animation: "gangioFadeUp 0.25s ease-out both",
    "& .badge": {
      display: "inline-grid",
      placeItems: "center",
      width: "56px",
      height: "56px",
      marginBottom: "12px",
      borderRadius: "18px",
      color: "#fff",
      background: "linear-gradient(135deg, #10b981, #0ea5e9)",
      boxShadow: "0 12px 28px -12px rgba(16, 185, 129, 0.8)",
      animation: "gangioPop 0.4s ease-out both",
    },
    "& h2": { margin: 0, fontSize: "24px", fontWeight: 900, letterSpacing: "-0.02em" },
    "& p": { margin: "8px auto 0", maxWidth: "360px", fontSize: "14px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Field = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    height: "50px",
    padding: "0 14px",
    borderRadius: "14px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    transition: "box-shadow 0.15s",
    "&:focus-within": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "&[data-state=found]": { boxShadow: "inset 0 0 0 2px #10b981", color: "#10b981" },
    "&[data-state=invalid]": { boxShadow: "inset 0 0 0 2px #ef4444" },
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "100%",
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      "&::placeholder": { color: "var(--md-sys-color-on-surface-variant)", opacity: 0.6, fontWeight: 500 },
    },
  },
});

const Hint = styled("div", {
  base: {
    minHeight: "18px",
    margin: "8px 4px 0",
    fontSize: "12px",
    color: "var(--md-sys-color-on-surface-variant)",
    "& .bad": { color: "#ef4444", fontWeight: 600 },
  },
});

const Card = styled("div", {
  base: {
    marginTop: "14px",
    overflow: "hidden",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    animation: "gangioFadeUp 0.3s ease-out both",
    "& .banner": {
      height: "84px",
      backgroundColor: "color-mix(in srgb, #10b981 35%, var(--md-sys-color-surface-container-highest))",
      backgroundImage: "linear-gradient(135deg, rgba(16,185,129,0.6), rgba(14,165,233,0.5))",
      backgroundSize: "cover",
      backgroundPosition: "center",
    },
    "& .body": { display: "flex", alignItems: "flex-end", gap: "12px", padding: "0 16px", marginTop: "-28px" },
    "& .icon": {
      flexShrink: 0,
      width: "64px",
      height: "64px",
      display: "grid",
      placeItems: "center",
      overflow: "hidden",
      borderRadius: "20px",
      fontSize: "24px",
      fontWeight: 900,
      color: "#fff",
      background: "linear-gradient(135deg, #10b981, #059669)",
      border: "4px solid var(--md-sys-color-surface-container-high)",
    },
    "& .icon img": { width: "100%", height: "100%", objectFit: "cover" },
    "& .txt": { minWidth: 0, display: "flex", flexDirection: "column", gap: "2px", paddingBottom: "4px" },
    "& .txt strong": { fontSize: "17px", fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .txt span": { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .dot": { width: "8px", height: "8px", borderRadius: "50%", background: "#10b981" },
    "& .from": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      margin: "12px 16px 14px",
      padding: "8px 10px",
      borderRadius: "12px",
      fontSize: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    },
    "& .from img": { width: "20px", height: "20px", borderRadius: "50%", objectFit: "cover" },
    "& .from span": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  },
});

const Foot = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    marginTop: "20px",
    "& > span": { flex: 1 },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "40px",
      padding: "0 16px",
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
      color: "#fff",
      background: "linear-gradient(135deg, #10b981, #059669)",
      boxShadow: "0 8px 20px -10px rgba(16, 185, 129, 0.9)",
      _hover: { filter: "brightness(1.08)" },
    },
  },
});
