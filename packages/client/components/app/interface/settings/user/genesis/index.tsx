import { For, JSX, Match, Show, Switch, createResource, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GENESIS_TIERS, genesisTierIcon, useGenesisTierName } from "@revolt/app/interface/GenesisIcon";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { CircularProgress, Column } from "@revolt/ui";

import { BoostSlots } from "../../../../../../src/interface/GenesisShowcase";
import { EmptyNote } from "../../_layout/Fields";
import { RowButton, SettingsCard, SettingsRow } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

type Payment = { kind: string; amount: number; currency?: string; refunded: boolean; at: string };

type Details = {
  active: boolean;
  until: string | null;
  plan: string | null;
  cancel_at_period_end: boolean;
  trialing: boolean;
  trial_eligible: boolean;
  since: string | null;
  tier: number;
  months_held: number;
  boost_servers: (string | null)[];
  /** the subscription's own status, empty for gifts and codes */
  status: "active" | "trialing" | "past_due" | null;
  price: string | null;
  period_end: string | null;
  code_until: string | null;
  next_coins: string | null;
  monthly_coins: number;
  payments: Payment[];
};

async function call<T>(path: string, token?: string): Promise<T> {
  const res = await fetch(`/api/billing/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

/**
 * Your Genesis plan: what you have, what it costs and when, and where to change it
 */
export function GenesisSettings() {
  const { t } = useLingui();
  const state = useState();
  const navigate = useNavigate();
  const { closeAll } = useModals();
  const tierName = useGenesisTierName();
  const token = () => state.auth.getSession()?.token;

  const [details, { refetch }] = createResource(() => call<Details>("details", token()));
  const [catalog] = createResource(() =>
    fetch("/api/billing/public/catalog")
      .then((r) => r.json() as Promise<{ mode: string }>)
      .catch(() => undefined),
  );
  const [opening, setOpening] = createSignal(false);
  const [error, setError] = createSignal<string>();

  /** Errors make a resource throw when read, so read it through this */
  const mine = () => (details.error ? undefined : details.latest);
  /** Paid by card, as opposed to a gift or a code */
  const card = () => !!mine()?.status;

  // back from the payment partner's page, where the plan may have changed
  let left = false;
  const onFocus = () => {
    if (!left) return;
    left = false;
    void refetch();
  };
  onMount(() => window.addEventListener("focus", onFocus));
  onCleanup(() => window.removeEventListener("focus", onFocus));

  async function manage() {
    setError(undefined);
    setOpening(true);
    try {
      const { url } = await call<{ url: string }>("portal", token());
      left = true;
      window.open(url, "_blank", "noopener");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOpening(false);
    }
  }

  const go = (path: string) => {
    closeAll();
    navigate(path);
  };

  const day = (at?: string | null) =>
    at ? new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "";
  const ends = () => day(mine()?.period_end ?? mine()?.code_until ?? mine()?.until);

  const planName = () => {
    switch (mine()?.plan) {
      case "genesis_1m":
        return t`Monthly`;
      case "genesis_3m":
        return t`Every 3 months`;
      case "genesis_12m":
        return t`Yearly`;
      default:
        return t`Gift or code`;
    }
  };
  const planPrice = () => {
    const price = mine()?.price;
    switch (mine()?.plan) {
      case "genesis_1m":
        return t`${price} a month`;
      case "genesis_3m":
        return t`${price} every 3 months`;
      case "genesis_12m":
        return t`${price} a year`;
      default:
        return t`Nothing to pay, it doesn't renew`;
    }
  };

  /** The one line that matters: what happens next, and when */
  const next = () => {
    const date = ends();
    const price = mine()?.price;
    const m = mine()!;
    if (m.status === "past_due") return t`Your last payment didn't go through. Update your card to keep Genesis.`;
    if (!m.status) return t`Active until ${date}`;
    if (m.cancel_at_period_end) return t`You keep everything until ${date} and won't be charged again.`;
    if (m.trialing) return t`Free until ${date}, then ${price} is charged.`;
    return t`Renews on ${date} for ${price}.`;
  };

  const status = (): { text: string; tone: "good" | "warn" | "bad" } => {
    const m = mine()!;
    if (m.status === "past_due") return { text: t`Payment failed`, tone: "bad" };
    if (m.cancel_at_period_end) return { text: t`Cancelled`, tone: "warn" };
    return { text: m.trialing ? t`Free trial` : t`Active`, tone: "good" };
  };

  /** "Sapphire in 2 months" */
  const nextMark = () => {
    const tier = GENESIS_TIERS[mine()?.tier || 1];
    if (!tier) return t`You have the highest mark.`;
    const name = tierName(tier.tier);
    const count = Math.max(1, tier.months - (mine()?.months_held ?? 0));
    return count === 1 ? t`${name} in about a month` : t`${name} in about ${count} months`;
  };

  /** The plan ends before more coins would come */
  const lastCoins = () => {
    const m = mine();
    const end = m?.cancel_at_period_end ? m.period_end : m?.status ? null : m?.code_until;
    return !!end && !!m?.next_coins && new Date(m.next_coins) >= new Date(end);
  };

  const coins = () => {
    const amount = (mine()?.monthly_coins ?? 1000).toLocaleString();
    const date = day(mine()?.next_coins);
    if (mine()?.trialing) return t`${amount} coins a month, starting with your first payment`;
    return date ? t`Next ${amount} coins on ${date}` : t`${amount} coins a month`;
  };

  const paymentName = (kind: string) => {
    if (kind.startsWith("coins_")) {
      const amount = Number(kind.slice(6)).toLocaleString();
      return t`${amount} Gang Coins`;
    }
    switch (kind) {
      case "boost_30d":
        return t`Server boost · 30 days`;
      case "gift_genesis_1m":
        return t`Genesis gift · 1 month`;
      case "gift_genesis_12m":
        return t`Genesis gift · 1 year`;
      case "genesis_3m":
        return t`Genesis · 3 months`;
      case "genesis_12m":
        return t`Genesis · 1 year`;
      default:
        return t`Genesis · 1 month`;
    }
  };
  const money = (p: Payment) => {
    try {
      return (p.amount / 100).toLocaleString(undefined, { style: "currency", currency: (p.currency || "usd").toUpperCase() });
    } catch {
      return (p.amount / 100).toFixed(2);
    }
  };

  const manageRow = (icon: string, title: JSX.Element, description: JSX.Element) => (
    <SettingsRow
      icon={icon}
      title={title}
      description={description}
      control={
        <RowButton type="button" disabled={opening()} onClick={manage}>
          <Trans>Open</Trans>
        </RowButton>
      }
    />
  );

  return (
    <Switch>
      <Match when={details.error}>
        <SettingsCard>
          <SettingsRow
            icon="cloud_off"
            title={<Trans>Your plan couldn't be loaded</Trans>}
            control={
              <RowButton type="button" onClick={() => refetch()}>
                <Trans>Try again</Trans>
              </RowButton>
            }
          />
        </SettingsCard>
      </Match>
      <Match when={!mine()}>
        <CircularProgress />
      </Match>
      <Match when={mine()}>
        <Column gap="lg">
          <Plan>
            <img src={genesisTierIcon(mine()!.tier || 1)} width={56} height={56} alt="" />
            <Show
              when={mine()!.active}
              fallback={
                <>
                  <div class="text">
                    <strong>Genesis</strong>
                    <span>
                      <Trans>An animated profile set, 4K streams, 400 MB uploads, 2 server boosts and coins every month.</Trans>
                    </span>
                  </div>
                  <RowButton type="button" data-kind="primary" onClick={() => go("/genesis?plan=genesis_1m")}>
                    <Show when={mine()!.trial_eligible} fallback={<Trans>Get Genesis</Trans>}>
                      <Trans>Start your free month</Trans>
                    </Show>
                  </RowButton>
                </>
              }
            >
              <div class="text">
                <strong>
                  {mine()!.tier > 1 ? `Genesis · ${tierName(mine()!.tier)}` : "Genesis"}
                  <em data-tone={status().tone}>{status().text}</em>
                </strong>
                <span>{next()}</span>
              </div>
              <Show when={card()}>
                <RowButton type="button" data-kind="primary" disabled={opening()} onClick={manage}>
                  <Show
                    when={mine()!.status === "past_due"}
                    fallback={
                      <Show when={mine()!.cancel_at_period_end} fallback={<Trans>Manage plan</Trans>}>
                        <Trans>Keep Genesis</Trans>
                      </Show>
                    }
                  >
                    <Trans>Update card</Trans>
                  </Show>
                </RowButton>
              </Show>
            </Show>
          </Plan>
          <Show when={error()}>
            <Problem role="alert">{error()}</Problem>
          </Show>
          <Show when={catalog()?.mode && catalog()!.mode !== "production"}>
            <Small>
              <Trans>Test mode: no real money is charged</Trans>
            </Small>
          </Show>

          <Show when={mine()!.active}>
            <SettingsSection id="plan" title={<Trans>Your plan</Trans>}>
              <SettingsCard>
                <SettingsRow icon="workspace_premium" title={planName()} description={planPrice()} />
                <SettingsRow
                  icon="event"
                  title={
                    <Show when={card() && !mine()!.cancel_at_period_end} fallback={<Trans>Ends on</Trans>}>
                      <Trans>Next payment</Trans>
                    </Show>
                  }
                  description={ends()}
                />
                <Show when={!lastCoins()}>
                  <SettingsRow icon="toll" title={<Trans>Monthly coins</Trans>} description={coins()} />
                </Show>
                <SettingsRow icon="calendar_month" title={<Trans>Member since</Trans>} description={day(mine()!.since)} />
                <SettingsRow icon="trending_up" title={<Trans>Your next mark</Trans>} description={nextMark()} />
              </SettingsCard>
            </SettingsSection>

            <Show when={card()}>
              <SettingsSection
                id="manage"
                title={<Trans>Manage</Trans>}
                description={<Trans>These open on the secure page of Polar, our payment partner.</Trans>}
              >
                <SettingsCard>
                  {manageRow("credit_card", <Trans>Payment method</Trans>, <Trans>Change the card you pay with</Trans>)}
                  {manageRow("receipt_long", <Trans>Invoices</Trans>, <Trans>Download an invoice or fix your billing details</Trans>)}
                  <Show when={!mine()!.cancel_at_period_end}>
                    {manageRow(
                      "cancel",
                      <Trans>Cancel Genesis</Trans>,
                      <Trans>You keep everything until the end of the time you have</Trans>,
                    )}
                  </Show>
                </SettingsCard>
              </SettingsSection>
            </Show>

            <SettingsSection id="boosts" title={<Trans>Your boosts</Trans>}>
              <BoostSlots slots={mine()!.boost_servers} />
            </SettingsSection>
          </Show>

          <SettingsSection id="payments" title={<Trans>Payments</Trans>}>
            <Show
              when={mine()!.payments.length}
              fallback={
                <EmptyNote icon="receipt_long" title={<Trans>No payments yet</Trans>} />
              }
            >
              <SettingsCard>
                <For each={mine()!.payments}>
                  {(p) => (
                    <SettingsRow
                      title={paymentName(p.kind)}
                      description={day(p.at)}
                      control={
                        <Amount data-refunded={p.refunded ? "" : undefined}>
                          {money(p)}
                          <Show when={p.refunded}>
                            <small>
                              <Trans>Refunded</Trans>
                            </small>
                          </Show>
                        </Amount>
                      }
                    />
                  )}
                </For>
              </SettingsCard>
            </Show>
          </SettingsSection>

          <SettingsCard>
            <SettingsRow
              icon="redeem"
              title={<Trans>Gifts and codes</Trans>}
              description={<Trans>Gift Genesis to a friend, or redeem a code you got</Trans>}
              chevron
              onClick={() => go("/genesis#genesis-gifts")}
            />
          </SettingsCard>
        </Column>
      </Match>
    </Switch>
  );
}

const Plan = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "16px",
    padding: "20px",
    borderRadius: "18px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    "& > img": { flexShrink: 0 },
    "& .text": { flex: "1 1 220px", minWidth: 0, display: "flex", flexDirection: "column", gap: "4px" },
    "& strong": { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px 10px", fontSize: "18px", fontWeight: 900 },
    "& .text > span": { fontSize: "13px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& em": { padding: "2px 8px", borderRadius: "7px", fontSize: "11.5px", fontStyle: "normal", fontWeight: 800, color: "#fff", background: "#0b8a61" },
    "& em[data-tone=warn]": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "& em[data-tone=bad]": { background: "#e5484d" },
    "& button": { height: "40px", padding: "0 18px" },
    "& button[data-kind=primary]": { color: "#fff", background: "#7C5CFF" },
  },
});

const Amount = styled("span", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    fontSize: "14px",
    fontWeight: 800,
    fontVariantNumeric: "tabular-nums",
    "& small": { fontSize: "11.5px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "&[data-refunded]": { color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Small = styled("span", {
  base: { fontSize: "12.5px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
});

const Problem = styled("div", {
  base: { padding: "12px 16px", borderRadius: "12px", fontSize: "13px", fontWeight: 700, color: "#ff8f93", background: "rgba(229, 72, 77, 0.12)" },
});
