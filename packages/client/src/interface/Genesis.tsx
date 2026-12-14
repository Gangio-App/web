import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { Header, main } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { HeaderIcon } from "./common/CommonHeader";

type Plan = {
  kind: "genesis" | "coins" | "gift";
  months?: number;
  coins?: number;
  bonus?: number;
  days?: number;
  price: string;
  available: boolean;
};

type Catalog = {
  mode: string;
  ready: boolean;
  monthly_coins: number;
  boost_slots: number;
  plans: Record<string, Plan>;
};

type Me = {
  active: boolean;
  until: string | null;
  plan: string | null;
  cancel_at_period_end: boolean;
  since: string | null;
  boost_servers: (string | null)[];
  gifts: { code: string; days: number; redeemed: boolean; void: boolean; at: string }[];
};

async function call<T>(path: string, token: string | undefined, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`/api/billing/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

const GENESIS_BADGE = "/assets/badges/genesis.svg";

/**
 * Genesis: the paid membership, plus coin packs, gifts and codes
 */
export function Genesis() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [catalog] = createResource(() =>
    fetch("/api/billing/public/catalog").then((r) => r.json() as Promise<Catalog>),
  );
  const [me, { mutate, refetch }] = createResource(token, (tk) => call<Me>("me", tk).catch(() => null));

  const [busy, setBusy] = createSignal<string>();
  const [error, setError] = createSignal<string>();
  const [code, setCode] = createSignal("");
  const [redeemed, setRedeemed] = createSignal<string>();
  const [copied, setCopied] = createSignal<string>();

  // back from checkout: the webhook may land a moment later, so look again shortly
  if (new URLSearchParams(location.search).has("checkout")) {
    setTimeout(() => refetch(), 2500);
    setTimeout(() => refetch(), 8000);
  }

  async function buy(product: string) {
    setError(undefined);
    setBusy(product);
    try {
      const { url } = await call<{ url: string }>("checkout", token(), { product });
      location.href = url;
    } catch (e) {
      setError((e as Error).message);
      setBusy(undefined);
    }
  }

  async function manage() {
    setError(undefined);
    setBusy("portal");
    try {
      const { url } = await call<{ url: string }>("portal", token());
      window.open(url, "_blank", "noopener");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  async function redeem(e: Event) {
    e.preventDefault();
    if (!code().trim()) return;
    setError(undefined);
    setRedeemed(undefined);
    setBusy("redeem");
    try {
      const r = await call<{ kind: string; days?: number; coins?: number }>("redeem", token(), { code: code() });
      setCode("");
      const coins = r.coins?.toLocaleString();
      setRedeemed(r.kind === "coins" ? t`${coins} Gang Coins added to your wallet` : t`Genesis added for ${r.days} days`);
      refetch();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  async function setBoost(slot: number, server: string | null) {
    setError(undefined);
    try {
      mutate(await call<Me>("boost", token(), { slot, server }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function copy(text: string) {
    navigator.clipboard.writeText(text);
    setCopied(text);
    setTimeout(() => setCopied((c) => (c === text ? undefined : c)), 1500);
  }

  const plan = (key: string) => catalog()?.plans[key];
  const can = (key: string) => !!catalog()?.ready && !!plan(key)?.available;
  const until = () => (me()?.until ? new Date(me()!.until!).toLocaleDateString() : "");
  const myServers = () => [...client().servers.values()].sort((a, b) => a.name.localeCompare(b.name));

  const plans = () => [
    { key: "genesis_1m", title: t`Monthly`, per: t`a month`, note: t`Cancel any time` },
    { key: "genesis_3m", title: t`3 months`, per: t`every 3 months`, note: t`$3.33 a month · save 17%`, pick: true },
    { key: "genesis_12m", title: t`Yearly`, per: t`a year`, note: t`$3.33 a month · save 17%` },
  ];

  const perks = () => [
    { icon: "verified", title: t`Genesis badge`, text: t`Next to your name on your profile, for everyone to see.` },
    { icon: "rocket_launch", title: t`2 server boosts`, text: t`Put them on any servers you're in and move them whenever you like.` },
    {
      icon: "toll",
      title: t`1,000 Gang Coins every month`,
      text: t`Dropped into your wallet each month you're a member.`,
    },
    { icon: "sell", title: t`10% off in the Gang Shop`, text: t`Every frame, name style and decoration costs less.` },
    { icon: "upload_file", title: t`Bigger uploads`, text: t`Send files up to 500 MB anywhere.`, soon: true },
    { icon: "screen_share", title: t`HD screen share`, text: t`Share up to 1440p at 60 fps.`, soon: true },
    { icon: "text_fields", title: t`Genesis name styles`, text: t`Name effects and fonts only members can wear.`, soon: true },
  ];

  const packs = () => ["coins_1000", "coins_5500", "coins_12000", "coins_26000"];

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <Symbol>diamond</Symbol>
        </HeaderIcon>
        <Trans>Genesis</Trans>
      </Header>
      <div class={main()} use:scrollable>
        <Page>
          {/* hero */}
          <Hero>
            <img class="badge" src={GENESIS_BADGE} alt="" draggable={false} />
            <h1>Genesis</h1>
            <p>
              <Trans>Support Gangio and get more out of it: a badge, two server boosts, monthly coins and shop discounts.</Trans>
            </p>
            <Show when={catalog() && !catalog()!.ready}>
              <span class="pill">
                <Trans>Payments open soon</Trans>
              </span>
            </Show>
            <Show when={catalog()?.ready && catalog()?.mode !== "production"}>
              <span class="pill">
                <Trans>Test mode: no real money is charged</Trans>
              </span>
            </Show>
          </Hero>

          <Show when={error()}>
            <Notice data-error="">{error()}</Notice>
          </Show>

          {/* your membership */}
          <Show when={me()?.active}>
            <Card class="status">
              <img src={GENESIS_BADGE} alt="" />
              <div class="grow">
                <strong>
                  <Trans>You have Genesis</Trans>
                </strong>
                <span>
                  <Show
                    when={me()!.plan && me()!.plan !== "code"}
                    fallback={<Trans>Active until {until()}</Trans>}
                  >
                    <Show when={me()!.cancel_at_period_end} fallback={<Trans>Renews on {until()}</Trans>}>
                      <Trans>Ends on {until()}</Trans>
                    </Show>
                  </Show>
                </span>
              </div>
              <Show when={me()!.plan && me()!.plan !== "code"}>
                <button class="ghost" disabled={busy() === "portal"} onClick={manage}>
                  <Trans>Manage plan</Trans>
                </button>
              </Show>
            </Card>

            <Section>
              <h2>
                <Trans>Your boosts</Trans>
              </h2>
              <p class="sub">
                <Trans>Each boost counts toward a server's level while you're a member.</Trans>
              </p>
              <div class="slots">
                <For each={me()!.boost_servers}>
                  {(server, i) => (
                    <Slot data-on={server ? "" : undefined}>
                      <img src="/assets/web/boosted.webp" alt="" />
                      <select
                        value={server ?? ""}
                        onChange={(e) => setBoost(i(), e.currentTarget.value || null)}
                      >
                        <option value="">{t`Not in use`}</option>
                        <For each={myServers()}>{(s) => <option value={s.id}>{s.name}</option>}</For>
                      </select>
                    </Slot>
                  )}
                </For>
              </div>
            </Section>
          </Show>

          {/* plans */}
          <Show when={!me()?.active || me()?.plan === "code"}>
            <Section>
              <h2>
                <Trans>Choose a plan</Trans>
              </h2>
              <div class="plans">
                <For each={plans()}>
                  {(p) => (
                    <PlanCard data-pick={p.pick ? "" : undefined}>
                      <Show when={p.pick}>
                        <span class="tag">
                          <Trans>Popular</Trans>
                        </span>
                      </Show>
                      <span class="name">{p.title}</span>
                      <span class="price">
                        {plan(p.key)?.price ?? "—"}
                        <small> / {p.per}</small>
                      </span>
                      <span class="note">{p.note}</span>
                      <button class="primary" disabled={!can(p.key) || !!busy()} onClick={() => buy(p.key)}>
                        <Show when={busy() === p.key} fallback={<Trans>Get Genesis</Trans>}>
                          <Trans>Opening checkout…</Trans>
                        </Show>
                      </button>
                    </PlanCard>
                  )}
                </For>
              </div>
              <p class="fine">
                <Trans>
                  Renews automatically at the price shown until you cancel. Cancelling stops the next payment; Genesis stays on
                  until the end of the time you paid for. Payments are handled by Polar, our merchant of record; taxes are
                  added at checkout where they apply.
                </Trans>
              </p>
            </Section>
          </Show>

          {/* perks */}
          <Section>
            <h2>
              <Trans>What you get</Trans>
            </h2>
            <div class="perks">
              <For each={perks()}>
                {(perk, i) => (
                  <Perk style={{ "animation-delay": `${i() * 40}ms` }}>
                    <span class="icon">
                      <Symbol size={22}>{perk.icon}</Symbol>
                    </span>
                    <div>
                      <strong>
                        {perk.title}
                        <Show when={perk.soon}>
                          <span class="soon">
                            <Trans>Soon</Trans>
                          </span>
                        </Show>
                      </strong>
                      <span>{perk.text}</span>
                    </div>
                  </Perk>
                )}
              </For>
            </div>
          </Section>

          {/* coin packs */}
          <Section>
            <h2>
              <Trans>Gang Coin packs</Trans>
            </h2>
            <p class="sub">
              <Trans>Top up your wallet for frames, name styles, gifts and server boosts.</Trans>
            </p>
            <div class="packs">
              <For each={packs()}>
                {(key) => (
                  <Pack type="button" disabled={!can(key) || !!busy()} onClick={() => buy(key)}>
                    <GangCoin size={34} />
                    <strong>{plan(key)?.coins?.toLocaleString() ?? "—"}</strong>
                    <Show when={plan(key)?.bonus}>
                      <span class="bonus">+{plan(key)!.bonus!.toLocaleString()} bonus</span>
                    </Show>
                    <span class="price">{plan(key)?.price ?? "—"}</span>
                  </Pack>
                )}
              </For>
            </div>
          </Section>

          {/* gifts and codes */}
          <Section class="two">
            <Card class="col">
              <h3>
                <Symbol size={20}>redeem</Symbol>
                <Trans>Gift Genesis</Trans>
              </h3>
              <p class="sub">
                <Trans>Buy a one-time code and send it to a friend. Gift codes never renew.</Trans>
              </p>
              <div class="row">
                <button class="ghost" disabled={!can("gift_genesis_1m") || !!busy()} onClick={() => buy("gift_genesis_1m")}>
                  <Trans>1 month · {plan("gift_genesis_1m")?.price ?? "—"}</Trans>
                </button>
                <button class="ghost" disabled={!can("gift_genesis_12m") || !!busy()} onClick={() => buy("gift_genesis_12m")}>
                  <Trans>1 year · {plan("gift_genesis_12m")?.price ?? "—"}</Trans>
                </button>
              </div>
              <Show when={me()?.gifts.length}>
                <div class="codes">
                  <For each={me()!.gifts}>
                    {(g) => (
                      <div class="code" data-used={g.redeemed || g.void ? "" : undefined}>
                        <code>{g.code}</code>
                        <span>
                          <Show
                            when={!g.redeemed && !g.void}
                            fallback={g.void ? <Trans>Refunded</Trans> : <Trans>Redeemed</Trans>}
                          >
                            <button class="copy" onClick={() => copy(g.code)}>
                              <Show when={copied() === g.code} fallback={<Trans>Copy</Trans>}>
                                <Trans>Copied</Trans>
                              </Show>
                            </button>
                          </Show>
                        </span>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </Card>

            <Card class="col">
              <h3>
                <Symbol size={20}>confirmation_number</Symbol>
                <Trans>Redeem a code</Trans>
              </h3>
              <p class="sub">
                <Trans>Codes can carry Genesis time or Gang Coins. Each code works once.</Trans>
              </p>
              <form class="row" onSubmit={redeem}>
                <input
                  placeholder="GNG-XXXX-XXXX-XXXX"
                  value={code()}
                  onInput={(e) => setCode(e.currentTarget.value)}
                  spellcheck={false}
                />
                <button class="primary" type="submit" disabled={!code().trim() || busy() === "redeem"}>
                  <Trans>Redeem</Trans>
                </button>
              </form>
              <Show when={redeemed()}>
                <Notice>{redeemed()}</Notice>
              </Show>
            </Card>
          </Section>
        </Page>
      </div>
    </Base>
  );
}

const Base = styled("div", {
  base: { display: "flex", flexDirection: "column", flexGrow: 1, minWidth: 0, minHeight: 0 },
});

const Page = styled("div", {
  base: {
    width: "100%",
    maxWidth: "920px",
    margin: "0 auto",
    padding: "24px 24px 64px",
    display: "flex",
    flexDirection: "column",
    gap: "28px",
    color: "var(--md-sys-color-on-surface)",
    "& button": { font: "inherit", cursor: "pointer" },
    "& button.primary": {
      padding: "10px 16px",
      border: "none",
      borderRadius: "10px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      transition: "filter var(--transitions-fast), transform 0.12s cubic-bezier(.23, 1, .32, 1)",
      "&:hover:not(:disabled)": { filter: "brightness(1.08)", transform: "translateY(-1px)" },
      "&:active:not(:disabled)": { transform: "scale(0.97)" },
    },
    "& button.ghost": {
      padding: "9px 14px",
      border: "1px solid var(--gangio-divider)",
      borderRadius: "10px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background-color var(--transitions-fast)",
      "&:hover:not(:disabled)": { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& button:disabled": { opacity: 0.5, cursor: "default" },
  },
});

const Hero = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    padding: "36px 24px 30px",
    borderRadius: "20px",
    textAlign: "center",
    background: "var(--md-sys-color-surface-container)",
    border: "1px solid var(--gangio-divider)",
    "& .badge": {
      width: "76px",
      height: "76px",
      animation: "tagArtIn 0.6s cubic-bezier(.34, 1.56, .64, 1) backwards",
      transition: "transform 0.4s cubic-bezier(.34, 1.56, .64, 1)",
      "&:hover": { transform: "rotate(-8deg) scale(1.06)" },
    },
    "& h1": { margin: 0, fontSize: "34px", fontWeight: 800, letterSpacing: "-0.02em" },
    "& p": { margin: 0, maxWidth: "460px", fontSize: "15px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .pill": {
      marginTop: "4px",
      padding: "4px 12px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
  },
});

const Notice = styled("div", {
  base: {
    padding: "10px 14px",
    borderRadius: "10px",
    fontSize: "14px",
    fontWeight: 600,
    color: "#10b981",
    background: "color-mix(in srgb, #10b981 12%, transparent)",
    animation: "gangioNoteIn 0.25s cubic-bezier(.23, 1, .32, 1)",
    "&[data-error]": { color: "#f87171", background: "color-mix(in srgb, #ef4444 12%, transparent)" },
  },
});

const Card = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "16px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
    border: "1px solid var(--gangio-divider)",
    "&.status img": { width: "44px", height: "44px" },
    "& .grow": { flex: 1, display: "flex", flexDirection: "column", gap: "2px" },
    "& .grow span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "&.col": { flexDirection: "column", alignItems: "stretch", gap: "10px" },
    "& h3": { display: "flex", alignItems: "center", gap: "8px", margin: 0, fontSize: "16px" },
    "& .row": { display: "flex", gap: "8px", flexWrap: "wrap" },
    "& .row > *": { flex: 1 },
    "& input": {
      minWidth: 0,
      padding: "10px 12px",
      border: "1px solid var(--gangio-divider)",
      borderRadius: "10px",
      font: "inherit",
      fontFamily: "var(--fonts-monospace, monospace)",
      letterSpacing: "0.04em",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      outline: "none",
      "&:focus": { borderColor: "var(--md-sys-color-primary)" },
    },
    "& .row > button": { flex: "0 0 auto" },
    "& .codes": { display: "flex", flexDirection: "column", gap: "6px" },
    "& .code": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "8px 10px",
      borderRadius: "10px",
      fontSize: "13px",
      background: "var(--md-sys-color-surface-container-high)",
      "&[data-used]": { opacity: 0.5 },
    },
    "& .copy": {
      padding: "3px 10px",
      border: "none",
      borderRadius: "6px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});

const Section = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 800 },
    "& .sub": { margin: 0, fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .fine": { margin: 0, fontSize: "12px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& .plans": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "12px" },
    "& .perks": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "10px" },
    "& .packs": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "10px" },
    "& .slots": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "10px" },
    "&.two": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "12px" },
  },
});

const PlanCard = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "20px 18px 18px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
    border: "1px solid var(--gangio-divider)",
    transition: "transform 0.2s cubic-bezier(.23, 1, .32, 1), border-color var(--transitions-fast)",
    "&:hover": { transform: "translateY(-2px)", borderColor: "color-mix(in srgb, var(--md-sys-color-primary) 50%, transparent)" },
    "&[data-pick]": { borderColor: "var(--md-sys-color-primary)" },
    "& .tag": {
      position: "absolute",
      top: "-10px",
      right: "14px",
      padding: "2px 10px",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
    "& .name": { fontSize: "14px", fontWeight: 700, color: "var(--md-sys-color-on-surface-variant)" },
    "& .price": { fontSize: "28px", fontWeight: 800, letterSpacing: "-0.02em" },
    "& .price small": { fontSize: "14px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& .note": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)", marginBottom: "8px" },
  },
});

const Perk = styled("div", {
  base: {
    display: "flex",
    gap: "12px",
    padding: "14px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    border: "1px solid var(--gangio-divider)",
    animation: "gangioNoteIn 0.3s cubic-bezier(.23, 1, .32, 1) backwards",
    "& .icon": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "40px",
      height: "40px",
      borderRadius: "12px",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& div": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& strong": { display: "flex", alignItems: "center", gap: "6px", fontSize: "14px" },
    "& span:not(.icon):not(.soon)": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .soon": {
      padding: "1px 7px",
      borderRadius: "999px",
      fontSize: "10px",
      fontWeight: 800,
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});

const Pack = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "4px",
    padding: "18px 12px 14px",
    border: "1px solid var(--gangio-divider)",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    transition: "transform 0.2s cubic-bezier(.23, 1, .32, 1), border-color var(--transitions-fast)",
    "&:hover:not(:disabled)": { transform: "translateY(-2px)", borderColor: "#10b981" },
    "&:hover:not(:disabled) svg, &:hover:not(:disabled) img": { transform: "rotate(-10deg) scale(1.08)" },
    "& svg, & img": { transition: "transform 0.3s cubic-bezier(.34, 1.56, .64, 1)" },
    "& strong": { fontSize: "20px", fontWeight: 800 },
    "& .bonus": { fontSize: "12px", fontWeight: 700, color: "#10b981" },
    "& .price": {
      marginTop: "6px",
      padding: "5px 14px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 700,
      background: "var(--md-sys-color-surface-container-highest)",
    },
  },
});

const Slot = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 12px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    border: "1px dashed var(--gangio-divider)",
    "&[data-on]": { borderStyle: "solid", borderColor: "#10b981" },
    "& img": { width: "22px", height: "22px", filter: "grayscale(1) opacity(.6)" },
    "&[data-on] img": { filter: "none" },
    "& select": {
      flex: 1,
      minWidth: 0,
      padding: "8px",
      border: "none",
      borderRadius: "8px",
      font: "inherit",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
    },
  },
});
