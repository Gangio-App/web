import { For, Match, Show, Switch, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  FamilyActivity,
  FamilyLink,
  FamilyUser,
  familyActivity,
  familyCode,
  familyDisconnect,
  familyRequest,
  familyRespond,
  familyStatus,
} from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar, Column } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Callout, RowButton, SettingsCard, SettingsRow } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

/** Avatar + name for someone the API described */
function Person(props: { user: FamilyUser; size?: number }) {
  const client = useClient();
  const [user] = createResource(
    () => props.user.id,
    (id) => client().users.get(id) ?? client().users.fetch(id).catch(() => undefined),
  );
  return (
    <PersonBase>
      <Avatar size={props.size ?? 36} src={user()?.animatedAvatarURL} fallback={props.user.username} />
      <span>
        <strong>{props.user.display_name || props.user.username}</strong>
        <small>
          {props.user.username}#{props.user.discriminator}
        </small>
      </span>
    </PersonBase>
  );
}

/**
 * Family Center: teens connect with a parent or guardian, who sees a weekly
 * summary of who they talk to and which servers they joined, never message content.
 */
export function FamilyCenter() {
  const { t } = useLingui();
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  const { pop } = useModals();
  const navigate = useNavigate();

  const [status, { refetch }] = createResource(() => familyStatus(token()).catch(() => ({ guardians: [], teens: [] })));
  const [role, setRole] = createSignal<"teen" | "guardian">();
  const [code, setCode] = createSignal<{ code: string; expires: string }>();
  const [input, setInput] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [note, setNote] = createSignal<{ text: string; error?: boolean }>();

  const active = (list?: FamilyLink[]) => (list ?? []).filter((l) => l.status === "active");
  const pending = (list?: FamilyLink[]) => (list ?? []).filter((l) => l.status === "pending");

  async function act(fn: () => Promise<unknown>, ok?: string) {
    setBusy(true);
    setNote(undefined);
    try {
      await fn();
      if (ok) setNote({ text: ok });
      await refetch();
    } catch (e) {
      setNote({ text: (e as Error).message, error: true });
    } finally {
      setBusy(false);
    }
  }

  const makeCode = () => act(async () => setCode(await familyCode(token())));
  const sendRequest = () =>
    act(async () => {
      const r = await familyRequest(token(), input());
      setInput("");
      const name = r.teen.username;
      setNote({ text: t`Request sent! ${name} needs to accept it in their Family Center.` });
    });

  const expiresIn = () => {
    const c = code();
    if (!c) return "";
    const hours = Math.max(1, Math.round((new Date(c.expires).getTime() - Date.now()) / 3600e3));
    return t`Expires in ${hours}h`;
  };

  return (
    <Column gap="lg">
      <Hero>
        <div class="art">
          <Symbol size={40}>family_restroom</Symbol>
        </div>
        <div>
          <h2>
            <Trans>Family Center</Trans>
          </h2>
          <p>
            <Trans>
              Stay in the loop on how your teen uses Gangio, without reading their messages. Teens choose to connect,
              and both of you can see exactly what's shared.
            </Trans>
          </p>
          <a
            href="/family-center"
            onClick={(e) => {
              e.preventDefault();
              pop();
              navigate("/family-center");
            }}
          >
            <Trans>Learn more about Family Center</Trans>
            <Symbol size={16}>arrow_forward</Symbol>
          </a>
        </div>
      </Hero>

      {/* requests waiting for this teen */}
      <Show when={pending(status()?.guardians).length}>
        <SettingsSection id="requests" title={<Trans>Requests</Trans>}>
          <SettingsCard>
            <For each={pending(status()?.guardians)}>
              {(link) => (
                <SettingsRow
                  title={<Person user={link.user} />}
                  description={<Trans>wants to connect as your parent or guardian.</Trans>}
                  control={
                    <>
                      <RowButton disabled={busy()} onClick={() => act(() => familyRespond(token(), link.user.id, false))}>
                        {t`Decline`}
                      </RowButton>
                      <RowButton
                        data-kind="primary"
                        disabled={busy()}
                        onClick={() => act(() => familyRespond(token(), link.user.id, true), t`You're connected.`)}
                      >
                        {t`Accept`}
                      </RowButton>
                    </>
                  }
                />
              )}
            </For>
          </SettingsCard>
        </SettingsSection>
      </Show>

      <SettingsSection
        id="connect"
        title={<Trans>Connect</Trans>}
        description={<Trans>The teen makes a code, the parent or guardian enters it, and the teen accepts.</Trans>}
      >
        <Roles>
          <button type="button" data-on={role() === "teen" ? "" : undefined} onClick={() => setRole("teen")}>
            <Symbol size={26}>school</Symbol>
            <strong>
              <Trans>I'm a teen</Trans>
            </strong>
            <span>
              <Trans>Make a code to share with your parent or guardian.</Trans>
            </span>
          </button>
          <button type="button" data-on={role() === "guardian" ? "" : undefined} onClick={() => setRole("guardian")}>
            <Symbol size={26}>shield_person</Symbol>
            <strong>
              <Trans>I'm a parent or guardian</Trans>
            </strong>
            <span>
              <Trans>Enter the code your teen gave you.</Trans>
            </span>
          </button>
        </Roles>

        <Switch>
          <Match when={role() === "teen"}>
            <SettingsCard>
              <Show
                when={code()}
                fallback={
                  <SettingsRow
                    icon="qr_code_2"
                    title={<Trans>Your connection code</Trans>}
                    description={<Trans>Codes work for 24 hours. Only share it with your parent or guardian.</Trans>}
                    control={
                      <RowButton data-kind="primary" disabled={busy()} onClick={makeCode}>
                        {t`Get code`}
                      </RowButton>
                    }
                  />
                }
              >
                {(c) => (
                  <CodeBox>
                    <span class="code">{c().code}</span>
                    <div class="row">
                      <RowButton onClick={() => navigator.clipboard.writeText(c().code)}>
                        <Symbol size={16}>content_copy</Symbol>
                        {t`Copy`}
                      </RowButton>
                      <small>{expiresIn()}</small>
                    </div>
                    <p>
                      <Trans>
                        Your parent or guardian enters this in Settings → Family Center. You'll get a request here to
                        accept.
                      </Trans>
                    </p>
                  </CodeBox>
                )}
              </Show>
            </SettingsCard>
          </Match>
          <Match when={role() === "guardian"}>
            <SettingsCard>
              <SettingsRow
                icon="key"
                tone="blue"
                title={<Trans>Teen's code</Trans>}
                below={
                  <CodeInput
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (input().trim()) sendRequest();
                    }}
                  >
                    <input
                      value={input()}
                      onInput={(e) => setInput(e.currentTarget.value.toUpperCase())}
                      placeholder="ABCD2345"
                      maxLength={12}
                      spellcheck={false}
                    />
                    <RowButton type="submit" data-kind="primary" disabled={busy() || !input().trim()}>
                      {t`Send request`}
                    </RowButton>
                  </CodeInput>
                }
              />
            </SettingsCard>
          </Match>
        </Switch>

        <Show when={note()}>
          {(n) => <Note data-error={n().error ? "" : undefined}>{n().text}</Note>}
        </Show>
      </SettingsSection>

      <Show when={active(status()?.teens).length || active(status()?.guardians).length}>
        <SettingsSection id="connections" title={<Trans>Connections</Trans>}>
          <SettingsCard>
            <For each={[...active(status()?.teens), ...active(status()?.guardians)]}>
              {(link) => (
                <SettingsRow
                  title={<Person user={link.user} />}
                  description={
                    status()?.teens.includes(link) ? <Trans>Your teen</Trans> : <Trans>Your parent or guardian</Trans>
                  }
                  control={
                    <RowButton disabled={busy()} onClick={() => act(() => familyDisconnect(token(), link.user.id))}>
                      {t`Disconnect`}
                    </RowButton>
                  }
                />
              )}
            </For>
            <For each={pending(status()?.teens)}>
              {(link) => (
                <SettingsRow
                  title={<Person user={link.user} />}
                  description={<Trans>Waiting for them to accept</Trans>}
                  control={
                    <RowButton disabled={busy()} onClick={() => act(() => familyDisconnect(token(), link.user.id))}>
                      {t`Cancel`}
                    </RowButton>
                  }
                />
              )}
            </For>
          </SettingsCard>
        </SettingsSection>
      </Show>

      <Show when={active(status()?.teens).length}>
        <SettingsSection
          id="activity"
          title={<Trans>This week</Trans>}
          description={<Trans>Updated live. Counts only, never message content.</Trans>}
        >
          <For each={active(status()?.teens)}>{(link) => <Summary token={token()} teen={link.user} />}</For>
        </SettingsSection>
      </Show>

      <Show when={active(status()?.guardians).length}>
        <SettingsSection
          id="activity"
          title={<Trans>What your guardian sees</Trans>}
          description={<Trans>The same weekly summary your parent or guardian gets.</Trans>}
        >
          <Summary token={token()} />
        </SettingsSection>
      </Show>

      <SettingsSection id="privacy" title={<Trans>What's shared</Trans>}>
        <Callout>
          <Symbol size={24}>lock</Symbol>
          <div>
            <strong>
              <Trans>Messages stay private.</Trans>
            </strong>
            <Trans>
              Guardians see who your teen messaged and how many messages they sent, servers they joined and friends
              they added in the last 7 days. They never see what anyone wrote. Either of you can disconnect at any time.
            </Trans>
          </div>
        </Callout>
      </SettingsSection>
    </Column>
  );
}

/** Weekly activity for one teen (or yourself) */
function Summary(props: { token?: string; teen?: FamilyUser }) {
  const [data] = createResource(
    () => props.teen?.id ?? "self",
    () => familyActivity(props.token, props.teen?.id).catch(() => undefined as FamilyActivity | undefined),
  );

  const total = () => (data()?.people ?? []).reduce((n, p) => n + p.count, 0);

  return (
    <SummaryCard>
      <Show when={props.teen}>
        <div class="who">
          <Person user={props.teen!} size={40} />
        </div>
      </Show>
      <Show when={data()} fallback={<div class="loading" />}>
        {(d) => (
          <>
            <div class="stats">
              <div>
                <b>{d().people.length}</b>
                <span>
                  <Trans>people messaged</Trans>
                </span>
              </div>
              <div>
                <b>{total()}</b>
                <span>
                  <Trans>messages sent</Trans>
                </span>
              </div>
              <div>
                <b>{d().servers.length}</b>
                <span>
                  <Trans>servers joined</Trans>
                </span>
              </div>
              <div>
                <b>{d().friends.length}</b>
                <span>
                  <Trans>new friends</Trans>
                </span>
              </div>
            </div>

            <Show when={d().people.length}>
              <h5>
                <Trans>Messaged</Trans>
              </h5>
              <ul>
                <For each={d().people.slice(0, 10)}>
                  {(p) => (
                    <li>
                      {"user" in p ? (
                        <Person user={p.user} size={28} />
                      ) : (
                        <span class="group">
                          <Symbol size={18}>groups</Symbol>
                          {p.group}
                        </span>
                      )}
                      <em>{p.count}</em>
                    </li>
                  )}
                </For>
              </ul>
            </Show>

            <Show when={d().servers.length}>
              <h5>
                <Trans>Joined servers</Trans>
              </h5>
              <ul>
                <For each={d().servers}>
                  {(s) => (
                    <li>
                      <span class="group">
                        <Symbol size={18}>dns</Symbol>
                        {s.name}
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            </Show>

            <Show when={d().friends.length}>
              <h5>
                <Trans>New friends</Trans>
              </h5>
              <ul>
                <For each={d().friends}>
                  {(f) => (
                    <li>
                      <Person user={f.user} size={28} />
                    </li>
                  )}
                </For>
              </ul>
            </Show>

            <Show when={!d().people.length && !d().servers.length && !d().friends.length}>
              <p class="quiet">
                <Trans>Nothing new in the last 7 days.</Trans>
              </p>
            </Show>
          </>
        )}
      </Show>
    </SummaryCard>
  );
}

const Hero = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "18px",
    padding: "22px",
    borderRadius: "22px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .art": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "76px",
      height: "76px",
      borderRadius: "24px",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
      animation: "gangioPop 0.45s ease-out both",
    },
    "& h2": { margin: 0, fontSize: "22px", fontWeight: 900 },
    "& p": { margin: "6px 0 10px", fontSize: "13px", lineHeight: 1.55, color: "var(--md-sys-color-on-surface-variant)" },
    "& a": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "13px",
      fontWeight: 800,
      color: "var(--md-sys-color-primary)",
      textDecoration: "none",
      _hover: { textDecoration: "underline" },
    },
    "@media (max-width: 768px)": { flexDirection: "column", alignItems: "flex-start" },
  },
});

const Roles = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
    "& button": {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "6px",
      padding: "16px",
      border: "none",
      borderRadius: "18px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
      transition: "transform 0.15s, box-shadow 0.15s",
      _hover: { transform: "translateY(-2px)" },
    },
    "& button > :first-child": { color: "var(--md-sys-color-primary)" },
    "& button strong": { fontSize: "14px" },
    "& button span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& button[data-on]": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)", background: "color-mix(in srgb, var(--md-sys-color-primary) 8%, transparent)" },
    "@media (max-width: 768px)": { gridTemplateColumns: "1fr" },
  },
});

const CodeBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    padding: "22px 16px",
    textAlign: "center",
    "& .code": {
      fontFamily: "var(--fonts-monospace)",
      fontSize: "32px",
      fontWeight: 900,
      letterSpacing: "0.18em",
      color: "var(--md-sys-color-primary)",
    },
    "& .row": { display: "flex", alignItems: "center", gap: "12px" },
    "& small": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& p": { margin: 0, maxWidth: "380px", fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const CodeInput = styled("form", {
  base: {
    display: "flex",
    gap: "8px",
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "40px",
      padding: "0 12px",
      border: "none",
      outline: "none",
      borderRadius: "12px",
      font: "inherit",
      fontFamily: "var(--fonts-monospace)",
      fontSize: "16px",
      fontWeight: 800,
      letterSpacing: "0.14em",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      "&:focus": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    },
    "& button": { height: "40px" },
  },
});

const Note = styled("div", {
  base: {
    padding: "10px 14px",
    borderRadius: "12px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--md-sys-color-primary)",
    background: "color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent)",
    "&[data-error]": { color: "#ef4444", background: "rgba(239,68,68,0.1)" },
  },
});

const PersonBase = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "10px",
    minWidth: 0,
    "& > span": { display: "flex", flexDirection: "column", minWidth: 0 },
    "& strong": { fontSize: "14px", fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& small": { fontSize: "12px", fontWeight: 500, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const SummaryCard = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    "& .loading": { height: "80px", borderRadius: "12px", background: "var(--md-sys-color-surface-container-high)", animation: "pulse 1.4s ease-in-out infinite" },
    "& .stats": { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px" },
    "& .stats > div": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      padding: "12px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .stats b": { fontSize: "22px", fontWeight: 900, color: "var(--md-sys-color-primary)" },
    "& .stats span": { fontSize: "11.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& h5": {
      margin: "4px 0 0",
      fontSize: "11px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-outline)",
    },
    "& ul": { margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "6px" },
    "& li": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" },
    "& li em": {
      fontStyle: "normal",
      fontSize: "12px",
      fontWeight: 800,
      padding: "2px 8px",
      borderRadius: "999px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .group": { display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: 600 },
    "& .quiet": { margin: 0, fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "@media (max-width: 768px)": { "& .stats": { gridTemplateColumns: "repeat(2, 1fr)" } },
  },
});
