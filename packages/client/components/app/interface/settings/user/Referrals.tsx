import { For, Match, Show, Switch, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import "./referrals.css";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { CircularProgress } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EmptyNote } from "../_layout/Fields";
import { RowButton, SettingsCard } from "../_layout/Rows";


interface Milestone {
  name: string;
  bit: number;
  referral_threshold: number;
  css_class?: string;
  icon_name?: string | null;
  translations?: Record<string, string>;
}

interface ReferralData {
  user_id: string;
  referral_code: string;
  count: number;
  rewards?: { verified: number; paid: number[] };
  milestones: Milestone[];
}

async function fetchReferralData(token: string): Promise<ReferralData | null> {
  try {
    const post = async (path: string) => {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      return res.ok ? res.json() : null;
    };
    const [info, rewards] = await Promise.all([
      post("/api/referrals/public/me"),
      post("/api/shop/public/referral-stars").catch(() => null),
    ]);
    return info ? { ...info, rewards } : null;
  } catch {
    return null;
  }
}

/**
 * Referrals settings page
 */
export function Referrals() {
  const client = useClient();
  const state = useState();
  const { i18n, t } = useLingui();
  const [copied, setCopied] = createSignal(false);

  const token = () => state.auth.getSession()?.token ?? "";
  const [data, { refetch }] = createResource(token, fetchReferralData);

  const referralLink = () => {
    const userId = client().user?.id;
    if (!userId) return "";
    return `${window.location.origin}/login/create?ref=${userId}`;
  };

  const milestoneName = (m: Milestone) => {
    const locale = i18n().locale;
    return m.translations?.[locale] || m.name;
  };

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(referralLink());
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  }

  async function shareLink() {
    const url = referralLink();
    if (!url) return;
    if ((navigator as Navigator & { share?: (data: ShareData) => Promise<void> }).share) {
      try {
        await (navigator as Navigator & { share: (data: ShareData) => Promise<void> }).share({
          title: "Gangio",
          text: t`Join me on Gangio!`,
          url,
        });
        return;
      } catch {
        /* ignore - fall back to copy */
      }
    }
    copyLink();
  }

  const nextMilestone = () => {
    const d = data();
    if (!d) return null;
    return d.milestones.find((m) => m.referral_threshold > d.count) ?? null;
  };

  const progressPercent = () => {
    const d = data();
    const next = nextMilestone();
    if (!d || !next) return 100;
    const prev =
      [...d.milestones]
        .filter((m) => m.referral_threshold <= d.count)
        .sort((a, b) => b.referral_threshold - a.referral_threshold)[0]
        ?.referral_threshold ?? 0;
    const total = next.referral_threshold - prev;
    const done = d.count - prev;
    return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
  };

  const rewardText = (text: string) => (
    <For each={text.split(/(\d+ GC|\bGC\b)/g)}>{part =>
      /^(\d+ )?GC$/.test(part)
        ? <span class="ref-coins">{part.slice(0, -2).trim()}<GangCoin size={16} /></span>
        : part
    }</For>
  );
  const paid = (threshold: number) => data()?.rewards?.paid.includes(threshold);
  const icon = (m: Milestone) => [1,3,5,10,25].includes(m.referral_threshold)
    ? "/referral-stars/" + m.referral_threshold + ".svg"
    : "/assets/badges/" + m.icon_name;
  return (
    <div class="referral-page">
      <section class="ref-intro">
        <img src="/referral-stars/25.svg" alt="" />
        <h2><Trans>Invite friends to Gangio</Trans></h2>
        <p>{rewardText(t`Earn 150 GC per verified invite and 200 GC for each star.`)}</p>
        <div class="ref-link">
          <input aria-label={t`Your link`} readOnly value={referralLink()} onFocus={e => e.currentTarget.select()} />
          <RowButton type="button" disabled={!referralLink()} data-kind="primary" onClick={copyLink}>
            <Symbol size={18}>{copied() ? "check" : "content_copy"}</Symbol>
            <Show when={copied()} fallback={<Trans>Copy</Trans>}><Trans>Copied</Trans></Show>
          </RowButton>
          <RowButton type="button" disabled={!referralLink()} onClick={shareLink}>
            <Symbol size={18}>share</Symbol><Trans>Share</Trans>
          </RowButton>
        </div>
      </section>
      <Switch>
        <Match when={data.loading}><CircularProgress /></Match>
        <Match when={data()}>{d => (
          <>
            <section class="ref-totals">
              <div><small><Trans>People referred</Trans></small><strong>{d().count}</strong></div>
              <div><small><Trans>Verified invites</Trans></small><strong>{d().rewards?.verified ?? "—"}</strong></div>
              <div><small><Trans>Star bonuses</Trans></small><strong>{d().rewards ? <span class="ref-coins">{d().rewards!.paid.length * 200}<GangCoin size={20} /></span> : "—"}</strong></div>
            </section>
            <section class="ref-track">
              <div class="ref-next">
                <Show when={nextMilestone()} fallback={<strong><Trans>All stars earned</Trans></strong>}>
                  {m => <strong><Trans>Next:</Trans> {milestoneName(m())}</strong>}
                </Show>
                <span>{d().count} / {nextMilestone()?.referral_threshold ?? d().count}</span>
              </div>
              <div class="ref-progress"><div style={{width:progressPercent()+"%"}} /></div>
              <div class="ref-stars">
                <For each={d().milestones}>{m => (
                  <div class="ref-tier" data-earned={m.referral_threshold <= d().count}
                    data-next={nextMilestone() === m}>
                    <img src={icon(m)} alt="" />
                    <strong>{milestoneName(m)}</strong>
                    <small><Symbol size={15}>{m.referral_threshold <= d().count ? "check_circle" : "group"}</Symbol>{m.referral_threshold}</small>
                    <b data-paid={!!paid(m.referral_threshold)}>
                      <Show when={paid(m.referral_threshold)}><Symbol size={14}>check</Symbol></Show>+200 <GangCoin size={15} />
                    </b>
                  </div>
                )}</For>
              </div>
              <p>{rewardText(t`Stars unlock on sign-up. Coin rewards count verified invites only.`)}</p>
              <Show when={!d().rewards}>
                <RowButton onClick={() => refetch()}><Trans>Retry</Trans></RowButton>
              </Show>
            </section>
          </>
        )}</Match>
        <Match when={!data()}>
          <SettingsCard>
            <EmptyNote icon="cloud_off" title={<Trans>Couldn't load your referrals</Trans>}
              text={<RowButton onClick={() => refetch()}><Trans>Try again</Trans></RowButton>} />
          </SettingsCard>
        </Match>
      </Switch>
    </div>
  );
}
