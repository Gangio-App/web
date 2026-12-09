import { For } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useModals } from "@revolt/modal";
import { Header, main } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { HeaderIcon } from "./common/CommonHeader";

/**
 * Learn more: what Family Center is, how to connect, what is and isn't shared
 */
export function FamilyCenterInfo() {
  const { t } = useLingui();
  const { openModal } = useModals();

  const openSettings = () => openModal({ type: "settings", config: "user", context: { page: "family" } });

  const steps = () => [
    { icon: "qr_code_2", title: t`Teen makes a code`, text: t`In Settings → Family Center, your teen taps "I'm a teen" and gets a code.` },
    { icon: "key", title: t`You enter it`, text: t`On your own Gangio account, pick "I'm a parent or guardian" and type the code.` },
    { icon: "handshake", title: t`Teen accepts`, text: t`Nothing is shared until your teen says yes. Either of you can disconnect any time.` },
  ];

  const sees = () => [
    { icon: "forum", text: t`Who they messaged and how many messages they sent` },
    { icon: "dns", text: t`Servers they joined` },
    { icon: "person_add", text: t`Friends they added` },
  ];
  const never = () => [
    { icon: "lock", text: t`What anyone wrote, in DMs or servers` },
    { icon: "photo_library", text: t`Pictures, files or voice` },
    { icon: "key_off", text: t`Their password or account controls` },
  ];

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <Symbol>family_restroom</Symbol>
        </HeaderIcon>
        <Trans>Family Center</Trans>
      </Header>

      <main class={main()}>
        <Scroll>
          <Hero>
            <span class="badge">
              <Symbol size={44}>family_restroom</Symbol>
            </span>
            <h1>
              <Trans>Family Center</Trans>
            </h1>
            <p>
              <Trans>
                A simple way for parents and guardians to know how their teen uses Gangio: who they talk to, which
                servers they join and who they add. Built on trust, so teens choose to connect and messages stay
                private.
              </Trans>
            </p>
            <button onClick={openSettings}>
              <Symbol size={18}>arrow_forward</Symbol>
              <Trans>Open Family Center</Trans>
            </button>
          </Hero>

          <Inner>
            <h2>
              <Trans>How to connect</Trans>
            </h2>
            <Steps>
              <For each={steps()}>
                {(step, i) => (
                  <div style={{ "animation-delay": `${i() * 70}ms` }}>
                    <span class="num">{i() + 1}</span>
                    <span class="ico">
                      <Symbol size={24}>{step.icon}</Symbol>
                    </span>
                    <strong>{step.title}</strong>
                    <span>{step.text}</span>
                  </div>
                )}
              </For>
            </Steps>

            <Split>
              <section data-tone="green">
                <h3>
                  <Symbol size={20}>visibility</Symbol>
                  <Trans>What guardians see</Trans>
                </h3>
                <small>
                  <Trans>A summary of the last 7 days</Trans>
                </small>
                <ul>
                  <For each={sees()}>
                    {(row) => (
                      <li>
                        <Symbol size={18}>{row.icon}</Symbol>
                        {row.text}
                      </li>
                    )}
                  </For>
                </ul>
              </section>
              <section data-tone="red">
                <h3>
                  <Symbol size={20}>visibility_off</Symbol>
                  <Trans>What guardians never see</Trans>
                </h3>
                <small>
                  <Trans>Privacy for teens is part of the deal</Trans>
                </small>
                <ul>
                  <For each={never()}>
                    {(row) => (
                      <li>
                        <Symbol size={18}>{row.icon}</Symbol>
                        {row.text}
                      </li>
                    )}
                  </For>
                </ul>
              </section>
            </Split>

            <h2>
              <Trans>Tools that keep everyone safer</Trans>
            </h2>
            <Tools>
              <For
                each={[
                  { icon: "forum", title: t`Who can message me`, text: t`Limit DMs to friends only.` },
                  { icon: "mark_email_unread", title: t`Message requests`, text: t`DMs from strangers wait until accepted.` },
                  { icon: "badge", title: t`Profile privacy`, text: t`Hide the About me from people who aren't friends.` },
                  { icon: "block", title: t`Block and report`, text: t`Block anyone, report messages to our team.` },
                ]}
              >
                {(tool) => (
                  <div>
                    <span class="ico">
                      <Symbol size={20}>{tool.icon}</Symbol>
                    </span>
                    <strong>{tool.title}</strong>
                    <span>{tool.text}</span>
                  </div>
                )}
              </For>
            </Tools>

            <h2>
              <Trans>Questions</Trans>
            </h2>
            <Faq>
              <For
                each={[
                  { q: t`Can a guardian read my messages?`, a: t`No. Family Center only shows counts and names, never what was written.` },
                  { q: t`Does my teen know they're connected?`, a: t`Yes. Teens have to accept the connection, and they can see the same summary their guardian sees.` },
                  { q: t`Can we disconnect?`, a: t`Either of you can disconnect at any time from Settings → Family Center.` },
                  { q: t`How many guardians can connect?`, a: t`Up to three parents or guardians per teen account.` },
                ]}
              >
                {(item) => (
                  <details>
                    <summary>
                      {item.q}
                      <Symbol size={20}>expand_more</Symbol>
                    </summary>
                    <p>{item.a}</p>
                  </details>
                )}
              </For>
            </Faq>
          </Inner>
        </Scroll>
      </main>
    </Base>
  );
}

const Base = styled("div", {
  base: { position: "relative", width: "100%", display: "flex", flexDirection: "column", minHeight: 0 },
});

const Scroll = styled("div", {
  base: { height: "100%", overflowY: "auto", padding: "20px 24px 56px", scrollbarColor: "var(--md-sys-color-outline-variant) transparent" },
});

const Hero = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "12px",
    padding: "48px 24px 72px",
    borderRadius: "28px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    "& .badge": {
      display: "grid",
      placeItems: "center",
      width: "88px",
      height: "88px",
      borderRadius: "28px",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
      animation: "gangioPop 0.5s ease-out both",
    },
    "& h1": { margin: 0, fontSize: "36px", fontWeight: 900, letterSpacing: "-0.02em" },
    "& p": { margin: 0, maxWidth: "560px", fontSize: "15px", lineHeight: 1.6, color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "44px",
      marginTop: "8px",
      padding: "0 20px",
      border: "none",
      borderRadius: "14px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { transform: "translateY(-1px)" },
    },
  },
});

const Inner = styled("div", {
  base: {
    maxWidth: "940px",
    margin: "-40px auto 0",
    display: "flex",
    flexDirection: "column",
    gap: "18px",
    "& > h2": { margin: "16px 0 0", fontSize: "20px", fontWeight: 900 },
  },
});

const Steps = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "12px",
    "& > div": {
      position: "relative",
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      padding: "20px",
      borderRadius: "20px",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "0 12px 30px -22px rgba(0,0,0,0.6)",
      animation: "gangioFadeUp 0.35s ease-out both",
    },
    "& .num": { position: "absolute", top: "16px", right: "18px", fontSize: "28px", fontWeight: 900, opacity: 0.12 },
    "& .ico": { display: "grid", placeItems: "center", width: "44px", height: "44px", borderRadius: "14px", color: "var(--md-sys-color-primary)", background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)" },
    "& strong": { fontSize: "15px" },
    "& span:last-child": { fontSize: "13px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "@media (max-width: 768px)": { gridTemplateColumns: "1fr" },
  },
});

const Split = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "12px",
    "& section": { padding: "20px", borderRadius: "20px", background: "var(--md-sys-color-surface-container)" },
    "& h3": { display: "flex", alignItems: "center", gap: "8px", margin: 0, fontSize: "16px", fontWeight: 900 },
    "& section[data-tone=red] h3": { color: "var(--md-sys-color-on-surface-variant)" },
    "& small": { display: "block", margin: "4px 0 12px", fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& ul": { margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: "10px" },
    "& li": { display: "flex", alignItems: "center", gap: "10px", fontSize: "13.5px", fontWeight: 600 },
    "@media (max-width: 768px)": { gridTemplateColumns: "1fr" },
  },
});

const Tools = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "10px",
    "& > div": { display: "flex", flexDirection: "column", gap: "4px", padding: "16px", borderRadius: "18px", background: "var(--md-sys-color-surface-container)" },
    "& .ico": { display: "grid", placeItems: "center", width: "36px", height: "36px", marginBottom: "4px", borderRadius: "12px", color: "var(--md-sys-color-on-surface-variant)", background: "var(--md-sys-color-surface-container-high)" },
    "& strong": { fontSize: "14px" },
    "& span:last-child": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Faq = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& details": { borderRadius: "16px", background: "var(--md-sys-color-surface-container)" },
    "& summary": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
      padding: "14px 16px",
      cursor: "pointer",
      listStyle: "none",
      fontSize: "14px",
      fontWeight: 700,
      "&::-webkit-details-marker": { display: "none" },
    },
    "& details[open] summary > :last-child": { transform: "rotate(180deg)" },
    "& p": { margin: 0, padding: "0 16px 14px", fontSize: "13px", lineHeight: 1.55, color: "var(--md-sys-color-on-surface-variant)" },
  },
});
