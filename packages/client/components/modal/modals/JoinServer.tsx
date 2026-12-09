import { Match, Show, Switch, createEffect, createSignal, on, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { PublicChannelInvite, ServerPublicInvite } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useNavigate } from "@revolt/routing";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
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
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={400}>
      <Shell>
        <Head>
          <div>
            <h2>
              <Trans>Join a server</Trans>
            </h2>
            <p>
              <Trans>Paste an invite link or code.</Trans>
            </p>
          </div>
          <button class="close" type="button" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={20}>close</Symbol>
          </button>
        </Head>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            join();
          }}
        >
          <Field data-state={lookup().state}>
            <Symbol size={18}>link</Symbol>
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
          </Field>

          <Switch>
            <Match when={found()}>
              {(invite) => (
                <Preview>
                  <Avatar
                    size={48}
                    shape="rounded-square"
                    src={invite().serverIcon?.createFileURL()}
                    fallback={invite().serverName}
                  />
                  <div class="txt">
                    <strong>{invite().serverName}</strong>
                    <span>
                      <i class="dot" />
                      {members(invite().memberCount)}
                      <Show when={invite().userName}>
                        {" · "}
                        {(() => {
                          const name = invite().userName;
                          return t`invited by ${name}`;
                        })()}
                      </Show>
                    </span>
                  </div>
                  <Show when={already()}>
                    <em>
                      <Trans>Joined</Trans>
                    </em>
                  </Show>
                </Preview>
              )}
            </Match>
            <Match when={lookup().state === "invalid"}>
              <Hint class="bad">
                <Trans>That invite doesn't exist or has expired.</Trans>
              </Hint>
            </Match>
          </Switch>

          <Show when={error()}>
            <Hint class="bad">{error()}</Hint>
          </Show>

          <Foot>
            <button
              type="button"
              class="link"
              onClick={() => {
                props.onClose();
                openModal({ type: "create_server", client: props.client });
              }}
            >
              <Trans>Create my own instead</Trans>
            </button>
            <button type="submit" class="primary" disabled={!found() || joining()}>
              <Show when={joining()}>
                <i class="spin" />
              </Show>
              {already() ? <Trans>Open server</Trans> : <Trans>Join</Trans>}
            </button>
          </Foot>
        </form>
      </Shell>
    </Dialog>
  );
}

const Shell = styled("div", {
  base: {
    width: "min(400px, calc(100vw - 32px))",
    padding: "20px",
    color: "var(--md-sys-color-on-surface)",
    "& form": { display: "flex", flexDirection: "column", gap: "10px" },
    "& .spin": {
      width: "14px",
      height: "14px",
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
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "12px",
    marginBottom: "14px",
    "& h2": { margin: 0, fontSize: "18px", fontWeight: 900 },
    "& p": { margin: "2px 0 0", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .close": {
      display: "grid",
      placeItems: "center",
      width: "30px",
      height: "30px",
      marginTop: "-4px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
    },
  },
});

const Field = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "42px",
    padding: "0 12px",
    borderRadius: "12px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "&:focus-within": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "&[data-state=found]": { boxShadow: "inset 0 0 0 2px #10b981" },
    "&[data-state=invalid]": { boxShadow: "inset 0 0 0 2px #ef4444" },
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "100%",
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      "&::placeholder": { color: "var(--md-sys-color-on-surface-variant)", opacity: 0.55, fontWeight: 500 },
    },
  },
});

const Preview = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "10px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    animation: "gangioFadeUp 0.2s ease-out both",
    "& .txt": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" },
    "& .txt strong": { fontSize: "15px", fontWeight: 800, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .txt span": {
      display: "flex",
      alignItems: "center",
      gap: "5px",
      fontSize: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    },
    "& .dot": { flexShrink: 0, width: "7px", height: "7px", borderRadius: "50%", background: "#10b981" },
    "& em": {
      fontStyle: "normal",
      fontSize: "11px",
      fontWeight: 800,
      padding: "2px 8px",
      borderRadius: "999px",
      color: "#10b981",
      background: "rgba(16,185,129,0.14)",
    },
  },
});

const Hint = styled("div", {
  base: {
    padding: "0 4px",
    fontSize: "12.5px",
    fontWeight: 600,
    "&.bad": { color: "#ef4444" },
  },
});

const Foot = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "10px",
    marginTop: "6px",
    "& button": { border: "none", cursor: "pointer", font: "inherit" },
    "& .link": {
      padding: 0,
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-primary)",
      background: "none",
      _hover: { textDecoration: "underline" },
    },
    "& .primary": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "38px",
      padding: "0 20px",
      borderRadius: "10px",
      fontSize: "14px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _disabled: { opacity: 0.45, cursor: "default" },
    },
  },
});
