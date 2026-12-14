import { For, Match, Show, Switch, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { CircularProgress, Column } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EmptyNote } from "../_layout/Fields";
import { RowButton, SettingsCard, SettingsRow } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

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
  milestones: Milestone[];
}

async function fetchReferralData(token: string): Promise<ReferralData | null> {
  try {
    const res = await fetch("/api/referrals/public/me", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (!res.ok) return null;
    return (await res.json()) as ReferralData;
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
  const { i18n } = useLingui();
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
          text: "Join me on Gangio!",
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

  const earned = () => data()?.milestones.filter((m) => m.referral_threshold <= data()!.count).length ?? 0;

  return (
    <Column gap="lg">
      <Hero>
        <span class="icon">
          <Symbol size={28} fill>
            group_add
          </Symbol>
        </span>
        <div class="text">
          <strong>
            <Trans>Invite friends to Gangio</Trans>
          </strong>
          <span>
            <Trans>Share your link. When friends sign up, you earn exclusive profile badges.</Trans>
          </span>
        </div>
      </Hero>

      <SettingsSection id="link" title={<Trans>Your link</Trans>}>
        <Switch>
          <Match when={data.loading}>
            <CircularProgress />
          </Match>
          <Match when={data()}>
            <LinkRow>
              <input readOnly value={referralLink()} onFocus={(e) => e.currentTarget.select()} />
              <RowButton type="button" data-kind="primary" onClick={copyLink}>
                <Symbol size={18}>{copied() ? "check" : "content_copy"}</Symbol>
                <Show when={copied()} fallback={<Trans>Copy</Trans>}>
                  <Trans>Copied</Trans>
                </Show>
              </RowButton>
              <RowButton type="button" onClick={shareLink}>
                <Symbol size={18}>share</Symbol>
                <Trans>Share</Trans>
              </RowButton>
            </LinkRow>
          </Match>
          <Match when={!data()}>
            <SettingsCard>
              <EmptyNote
                icon="cloud_off"
                title={<Trans>Couldn't load your referrals</Trans>}
                text={
                  <RowButton type="button" onClick={() => refetch()}>
                    <Trans>Try again</Trans>
                  </RowButton>
                }
              />
            </SettingsCard>
          </Match>
        </Switch>
      </SettingsSection>

      <Show when={data()}>
        {(d) => (
          <>
            <SettingsSection id="progress" title={<Trans>Progress</Trans>}>
              <Stats>
                <div>
                  <b>{d().count}</b>
                  <span>
                    <Trans>People referred</Trans>
                  </span>
                </div>
                <div>
                  <b>
                    {earned()}
                    <small> / {d().milestones.length}</small>
                  </b>
                  <span>
                    <Trans>Badges earned</Trans>
                  </span>
                </div>
              </Stats>
              <Show when={nextMilestone()}>
                {(next) => (
                  <SettingsCard>
                    <SettingsRow
                      icon="flag"
                      title={
                        <>
                          <Trans>Next:</Trans> {milestoneName(next())}
                        </>
                      }
                      description={
                        <Trans>{next().referral_threshold - d().count} more to unlock this badge</Trans>
                      }
                      control={
                        <b>
                          {d().count} / {next().referral_threshold}
                        </b>
                      }
                      below={
                        <Track>
                          <i style={{ width: `${progressPercent()}%` }} />
                        </Track>
                      }
                    />
                  </SettingsCard>
                )}
              </Show>
            </SettingsSection>

            <SettingsSection id="milestones" title={<Trans>Badges</Trans>}>
              <Badges>
                <For each={d().milestones}>
                  {(m) => (
                    <div data-earned={m.referral_threshold <= d().count ? "" : undefined}>
                      <Show
                        when={m.icon_name}
                        fallback={
                          <Symbol size={32} fill>
                            emoji_events
                          </Symbol>
                        }
                      >
                        <img src={`/assets/badges/${m.icon_name}`} alt="" />
                      </Show>
                      <strong>{milestoneName(m)}</strong>
                      <span>
                        <Show
                          when={m.referral_threshold <= d().count}
                          fallback={<Trans>{m.referral_threshold} referrals</Trans>}
                        >
                          <Trans>Unlocked</Trans>
                        </Show>
                      </span>
                    </div>
                  )}
                </For>
              </Badges>
            </SettingsSection>
          </>
        )}
      </Show>
    </Column>
  );
}

const Hero = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    padding: "20px",
    borderRadius: "18px",
    background: "color-mix(in srgb, var(--md-sys-color-primary) 12%, var(--md-sys-color-surface-container))",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 25%, transparent)",
    "& .icon": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "52px",
      height: "52px",
      borderRadius: "16px",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
    "& .text": { display: "flex", flexDirection: "column", gap: "4px" },
    "& strong": { fontSize: "18px", fontWeight: 900 },
    "& span": { fontSize: "13px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const LinkRow = styled("div", {
  base: {
    display: "flex",
    gap: "8px",
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "34px",
      padding: "0 12px",
      border: "none",
      borderRadius: "10px",
      font: "inherit",
      fontSize: "13px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      outline: "none",
    },
  },
});

const Stats = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
    "& > div": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      padding: "16px",
      borderRadius: "18px",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
    },
    "& b": { fontSize: "26px", fontWeight: 900 },
    "& small": { fontSize: "15px", color: "var(--md-sys-color-on-surface-variant)" },
    "& span": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Track = styled("div", {
  base: {
    height: "8px",
    borderRadius: "999px",
    overflow: "hidden",
    background: "color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)",
    "& i": { display: "block", height: "100%", borderRadius: "inherit", background: "var(--md-sys-color-primary)" },
  },
});

const Badges = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))",
    gap: "10px",
    "& > div": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      padding: "16px 10px",
      textAlign: "center",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 5%, transparent)",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& > div:not([data-earned]) img, & > div:not([data-earned]) svg": { filter: "grayscale(1)", opacity: 0.45 },
    "& > div[data-earned]": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
      color: "var(--md-sys-color-primary)",
    },
    "& img": { width: "40px", height: "40px", objectFit: "contain" },
    "& strong": { fontSize: "13px", fontWeight: 800, color: "var(--md-sys-color-on-surface)" },
    "& span": { fontSize: "11.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});
