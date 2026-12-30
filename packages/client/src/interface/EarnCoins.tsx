import { For, JSX, Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin as Coin } from "@revolt/app/interface/GangCoin";
import type { Quest, ShopProfile } from "@revolt/common/lib/gangio";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { SceneArt, ShopHero } from "./ShopHero";

/** Everything the shop page already knows how to say and do */
export interface EarnActions {
  busy: string | undefined;
  claimText: string;
  streakText: string;
  questText: (q: Quest) => string;
  questIcon: (id: string) => string;
  resetsIn: (endsAt: number) => string;
  milestoneLabel: (key: string) => string;
  milestoneIcon: (key: string) => string;
  milestoneAction: (key: string) => (() => void) | undefined;
  onCheckin: () => void;
  onClaim: (q: Quest) => void;
  onInvite: () => void;
}

const share = (value: number, goal: number) => (goal ? Math.min(1, Math.max(0, value / goal)) : 0);

// which of the seven days are behind us
const daysDone = (p: ShopProfile) => (p.can_checkin ? p.streak % 7 : p.streak ? ((p.streak - 1) % 7) + 1 : 0);

/** How check-ins and quests are worded, for the shop and the home page */
export function useEarnText() {
  const { t } = useLingui();
  const questText = (q: Quest) => {
    const goal = q.goal;
    return (
      {
        buddy10: t`Spend ${goal} minutes in voice with a friend`,
        chatDays4: t`Send messages on ${goal} different days this week`,
        voiceDays3: t`Join voice on ${goal} different days this week`,
        msgs20: t`Send ${goal} messages`,
        channels3: t`Chat in ${goal} different channels`,
        voice30: t`Spend ${goal} minutes in voice`,
        stream15: t`Stream your screen for ${goal} minutes`,
        friends3: t`Hang out in voice with ${goal} different friends`,
        checkin5: t`Check in on ${goal} days this week`,
      } as Record<string, string>
    )[q.id] ?? q.id;
  };
  const questIcon = (id: string) =>
    ({ buddy10: "group", chatDays4: "forum", voiceDays3: "headphones", msgs20: "chat", channels3: "forum", voice30: "headset_mic", stream15: "screen_share", friends3: "group", checkin5: "event_available" })[id] ?? "flag";
  const streakText = (p: ShopProfile) => {
    const streak = p.streak;
    return t`${streak} day streak`;
  };
  const claimText = (p: ShopProfile) => {
    const next = p.next_checkin;
    return t`Claim +${next}`;
  };
  const checkinDone = (p: ShopProfile) => {
    const coins = p.coins ?? 0;
    return t`+${coins} Gang Coins! See you tomorrow.`;
  };
  const questDone = (coins: number) => t`Quest complete! +${coins} Gang Coins`;
  return { questText, questIcon, streakText, claimText, checkinDone, questDone };
}

/** Today's coins, waiting on the shop's front page and at home */
export function DailyCoins(props: { p: ShopProfile; do: Pick<EarnActions, "busy" | "claimText" | "streakText" | "onCheckin">; plain?: boolean }) {
  return (
    <Daily data-plain={props.plain ? "" : undefined}>
      <img class="coin" src="/assets/web/shop/coin.webp" alt="" draggable={false} />
      <div class="txt">
        <strong>
          <Trans>Your daily coins are ready</Trans>
        </strong>
        <span class="run">
          <span class="days" aria-hidden="true">
            <For each={[1, 2, 3, 4, 5, 6, 7]}>
              {(day) => <i data-done={day <= daysDone(props.p) ? "" : undefined} data-next={day === daysDone(props.p) + 1 ? "" : undefined} />}
            </For>
          </span>
          {props.do.streakText}
        </span>
      </div>
      <button type="button" disabled={props.do.busy === "checkin"} onClick={() => props.do.onCheckin()}>
        {props.do.claimText}
      </button>
    </Daily>
  );
}

const Daily = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "20px",
    minHeight: "92px",
    padding: "14px 24px 14px 128px",
    borderRadius: "20px",
    color: "#fff",
    background: "url('/assets/web/shop/stars.svg') center / cover no-repeat, linear-gradient(100deg, #5b3fd1, #7c5cff)",
    animation: "gangioRise 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) backwards",
    "& .coin": { position: "absolute", left: "24px", top: "calc(50% - 41px)", width: "82px", animation: "gangioBob 4s ease-in-out infinite" },
    "& .txt": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "8px" },
    "& strong": { fontSize: "20px", fontWeight: 800, lineHeight: 1.2 },
    "& .run": { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 12px", fontSize: "14px", fontWeight: 600, color: "#ece7ff" },
    "& .days": { display: "flex", gap: "5px" },
    "& .days i": { width: "24px", height: "7px", borderRadius: "4px", background: "rgba(20, 8, 70, 0.4)" },
    "& .days i[data-done]": { background: "#ffd05c" },
    "& .days i[data-next]": { background: "#fff" },
    "& button": {
      flexShrink: 0,
      minHeight: "46px",
      padding: "8px 24px",
      border: "none",
      borderRadius: "14px",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 800,
      color: "#23134f",
      background: "#fff",
      boxShadow: "0 4px 0 #bdaaf5",
      cursor: "pointer",
      transition: "transform 0.14s cubic-bezier(.23, 1, .32, 1), box-shadow 0.14s",
      _hover: { transform: "translateY(-1px)", boxShadow: "0 5px 0 #bdaaf5" },
      _active: { transform: "translateY(3px)", boxShadow: "0 1px 0 #bdaaf5" },
      _disabled: { opacity: 0.6, cursor: "default" },
    },
    // on the home page: a calm card, the accent is on the button
    "&[data-plain]": {
      minHeight: "84px",
      background: "var(--md-sys-color-surface-container)",
      color: "var(--md-sys-color-on-surface)",
      "& .run": { color: "var(--md-sys-color-on-surface-variant)" },
      "& .days i": { background: "var(--md-sys-color-surface-container-highest)" },
      "& .days i[data-done]": { background: "#ffd05c" },
      "& .days i[data-next]": { background: "#7c5cff" },
      "& button": {
        color: "#fff",
        background: "#7c5cff",
        boxShadow: "0 4px 0 #5536d6",
        _hover: { boxShadow: "0 5px 0 #5536d6" },
        _active: { boxShadow: "0 1px 0 #5536d6" },
      },
    },
    "@media (max-width: 560px)": {
      flexWrap: "wrap",
      gap: "14px",
      padding: "16px 16px 20px 100px",
      "& .coin": { left: "14px", top: "14px", bottom: "auto", width: "70px" },
      "& strong": { fontSize: "17px" },
      "& .days i": { width: "18px" },
      "& button": { flex: "1 0 100%", marginLeft: "-84px" },
    },
    "@media (prefers-reduced-motion: reduce)": { animation: "none", "& .coin": { animation: "none" } },
  },
});

/** The purple top of the Earn coins page; the check-in sits right in it */
export function EarnHero(props: { p: ShopProfile; do: EarnActions }) {
  return (
    <ShopHero
      title={<Trans>Earn coins</Trans>}
      lead={<Trans>Chat, join voice and check in daily.</Trans>}
      balance={props.p.balance.toLocaleString()}
      actions={
        <Show
          when={props.p.can_checkin}
          fallback={
            <button class="cta" onClick={() => props.do.onInvite()}>
              <Trans>Invite friends</Trans>
            </button>
          }
        >
          <button class="cta" disabled={props.do.busy === "checkin"} onClick={() => props.do.onCheckin()}>
            <img src="/assets/web/gang-coin.svg" alt="" width="20" height="20" />
            {props.do.claimText}
          </button>
        </Show>
      }
      scene={
        <>
          <SceneArt name="coin-flat" class="far bob coin-a" />
          <SceneArt name="pile" class="mid chest" />
          <SceneArt name="mascot" class="near bob late ghost" />
          <SceneArt name="coin" class="near bob coin-b" />
        </>
      }
    />
  );
}

/** Check-in week, quests, ways to earn and one-time challenges on one page */
export function EarnCoins(props: { p: ShopProfile; quests: Quest[] | undefined; do: EarnActions }) {
  const { t } = useLingui();
  const rules = () => props.p.rules;

  const bonus = () => {
    const bonus = rules().checkin_week_bonus;
    return t`Bigger every day you keep your streak, +${bonus} bonus every 7th day`;
  };
  const referral = () => {
    const reward = rules().referral;
    return t`+${reward} for every friend who joins and verifies their email`;
  };

  const done = () => props.p.milestones.filter((m) => m.done).length;
  const milestones = () => [...props.p.milestones].sort((a, b) => Number(a.done) - Number(b.done));
  const doneText = () => {
    const d = done();
    const n = props.p.milestones.length;
    return t`${d} of ${n} done`;
  };

  return (
    <Page>
      <section class="panel week">
        <div class="say">
          <h2>
            <Trans>Daily check-in</Trans>
          </h2>
          <p>{bonus()}</p>
          <span class="streak">
            <Symbol size={18} fill>local_fire_department</Symbol>
            {props.do.streakText}
          </span>
        </div>
        <ol>
          <For each={[1, 2, 3, 4, 5, 6, 7]}>
            {(day) => (
              <li data-done={day <= daysDone(props.p) ? "" : undefined} data-next={day === daysDone(props.p) + 1 ? "" : undefined}>
                <small>{day}</small>
                <Show
                  when={day > daysDone(props.p)}
                  fallback={
                    <span class="tick">
                      <Symbol size={22} fill>check</Symbol>
                    </span>
                  }
                >
                  <img src={`/assets/web/shop/${day === 7 ? "pile" : "coin"}.webp`} alt="" />
                </Show>
                <b>
                  <Show when={day === daysDone(props.p) + 1} fallback={day === 7 && day > daysDone(props.p) ? `+${rules().checkin_week_bonus}` : "\u00a0"}>
                    +{props.p.next_checkin}
                  </Show>
                </b>
              </li>
            )}
          </For>
        </ol>
      </section>

      <For each={["daily", "weekly"] as const}>
        {(period) => {
          const list = () => props.quests?.filter((q) => q.period === period) ?? [];
          return (
            <Show when={list().length}>
              <section>
                <Head aside={props.do.resetsIn(list()[0].ends_at)} icon="schedule">
                  {period === "daily" ? <Trans>Daily quests</Trans> : <Trans>Weekly quests</Trans>}
                </Head>
                <div class="grid">
                  <For each={list()}>
                    {(q) => (
                      <article class="panel" data-done={q.claimed ? "" : undefined} data-ready={q.done && !q.claimed ? "" : undefined}>
                        <CardTop icon={props.do.questIcon(q.id)} done={q.claimed} coins={q.coins} />
                        <strong>{props.do.questText(q)}</strong>
                        <Show
                          when={q.done && !q.claimed}
                          fallback={
                            <Bar value={q.progress} goal={q.goal}>
                              <Show when={q.claimed}>
                                <Trans>Claimed</Trans>
                              </Show>
                            </Bar>
                          }
                        >
                          <button class="claim" disabled={props.do.busy === "q:" + q.id} onClick={() => props.do.onClaim(q)}>
                            <Coin size={16} /> +{q.coins}
                          </button>
                        </Show>
                      </article>
                    )}
                  </For>
                </div>
              </section>
            </Show>
          );
        }}
      </For>
      <Show when={props.quests && !props.quests.length}>
        <p class="note">
          <Trans>Quests are taking a break. Check back soon!</Trans>
        </p>
      </Show>

      <section>
        <Head>
          <Trans>Ways to earn</Trans>
        </Head>
        <div class="grid">
          <article class="panel">
            <CardTop icon="chat" />
            <strong>
              <Trans>Chat with people</Trans>
            </strong>
            <Bar value={props.p.today.chat} goal={rules().chat_daily_cap} />
          </article>
          <article class="panel">
            <CardTop icon="headset_mic" />
            <strong>
              <Trans>Hang out in voice</Trans>
            </strong>
            <Bar value={props.p.today.voice} goal={rules().voice_daily_cap} />
          </article>
          <button type="button" class="panel" onClick={() => props.do.onInvite()}>
            <CardTop icon="person_add" coins={rules().referral} />
            <strong>
              <Trans>Invite friends</Trans>
            </strong>
            <span>{referral()}</span>
          </button>
        </div>
        <p class="note">
          <Trans>Coins from chatting and voice are added every few minutes.</Trans>
        </p>
      </section>

      <Show when={props.p.milestones.length}>
        <section>
          <Head aside={doneText()} icon="flag">
            <Trans>Challenges</Trans>
          </Head>
          <div class="list">
            <For each={milestones()}>
              {(m) => {
                const go = () => (m.done ? undefined : props.do.milestoneAction(m.key));
                return (
                  <button type="button" class="panel line" disabled={!go()} data-done={m.done ? "" : undefined} onClick={() => go()?.()}>
                    <span class="ico">
                      <Symbol size={22} fill>{m.done ? "check" : props.do.milestoneIcon(m.key)}</Symbol>
                    </span>
                    <strong>{props.do.milestoneLabel(m.key)}</strong>
                    <span class="coins">
                      <Show when={!m.done} fallback={<Trans>Done</Trans>}>
                        <Coin size={16} /> {m.coins.toLocaleString()}
                      </Show>
                    </span>
                    <Show when={go()}>
                      <Symbol size={20}>chevron_right</Symbol>
                    </Show>
                  </button>
                );
              }}
            </For>
          </div>
        </section>
      </Show>
    </Page>
  );
}

function Head(props: { children: JSX.Element; aside?: string; icon?: string }) {
  return (
    <div class="head">
      <h2>{props.children}</h2>
      <Show when={props.aside}>
        <span>
          <Symbol size={16}>{props.icon}</Symbol>
          {props.aside}
        </span>
      </Show>
    </div>
  );
}

function CardTop(props: { icon: string; coins?: number; done?: boolean }) {
  return (
    <div class="top">
      <span class="ico">
        <Symbol size={24} fill>{props.done ? "check" : props.icon}</Symbol>
      </span>
      <Show when={props.coins}>
        <span class="coins">
          <Coin size={16} /> {props.coins!.toLocaleString()}
        </span>
      </Show>
    </div>
  );
}

function Bar(props: { value: number; goal: number; children?: JSX.Element }) {
  return (
    <div class="bar">
      <i>
        <u style={{ transform: `scaleX(${share(props.value, props.goal)})` }} />
      </i>
      <span>
        {Math.min(props.value, props.goal).toLocaleString()} / {props.goal.toLocaleString()}
      </span>
      <span>{props.children}</span>
    </div>
  );
}

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "36px",
    "& h2": { margin: 0, fontSize: "26px", fontWeight: 800, lineHeight: 1.2, color: "var(--md-sys-color-on-surface)" },
    "& .head": { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", marginBottom: "14px" },
    "& .head > span": { display: "flex", alignItems: "center", gap: "6px", fontSize: "14px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& .panel": {
      borderRadius: "20px",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.06)",
      border: "none",
      font: "inherit",
      textAlign: "left",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& button.panel": { cursor: "pointer", transition: "background 0.15s", _hover: { background: "var(--md-sys-color-surface-container-highest)" }, _disabled: { cursor: "default", background: "var(--md-sys-color-surface-container-high)" } },
    "& .panel strong": { fontSize: "16px", fontWeight: 700, lineHeight: 1.35, color: "var(--md-sys-color-on-surface)" },
    "& .grid": { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 235px), 1fr))", gap: "16px" },
    "& article.panel, & .grid > button.panel": { display: "flex", flexDirection: "column", alignItems: "stretch", gap: "14px", padding: "18px", fontSize: "14px", lineHeight: 1.45 },
    "& .grid .panel > :last-child": { marginTop: "auto" },
    "& .top": { display: "flex", alignItems: "center", justifyContent: "space-between" },
    "& .ico": { display: "grid", placeItems: "center", width: "48px", height: "48px", flexShrink: 0, borderRadius: "14px", color: "#fff", background: "#7C5CFF" },
    "& .coins": { display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "15px", fontWeight: 800, fontVariantNumeric: "tabular-nums", color: "var(--md-sys-color-on-surface)" },
    "& [data-done] .ico": { color: "#10b981", background: "color-mix(in srgb, #10b981 16%, transparent)" },
    "& [data-done] strong, & [data-done] .coins": { color: "var(--md-sys-color-on-surface-variant)" },
    "& [data-ready]": { boxShadow: "inset 0 0 0 2px #10b981" },
    "& .bar": { display: "grid", gridTemplateColumns: "auto auto", justifyContent: "space-between", rowGap: "8px", fontSize: "13px", fontWeight: 600, fontVariantNumeric: "tabular-nums" },
    "& .bar i": { gridColumn: "1 / -1", height: "8px", borderRadius: "4px", overflow: "hidden", background: "var(--md-sys-color-surface-container-lowest)" },
    "& .bar u": { display: "block", height: "100%", borderRadius: "4px", background: "#7C5CFF", transformOrigin: "left", transition: "transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1)" },
    "& [data-done] .bar u": { background: "#10b981" },
    "& .claim": {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "7px",
      height: "42px",
      border: "none",
      borderRadius: "12px",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 800,
      color: "#fff",
      background: "#0c9668",
      cursor: "pointer",
      transition: "background 0.15s",
      _hover: { background: "#0b8059" },
      _disabled: { opacity: 0.5, cursor: "default" },
    },
    "& .note": { margin: "14px 0 0", fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },

    "& .week": { display: "grid", gridTemplateColumns: "minmax(0, 0.8fr) minmax(0, 1.7fr)", alignItems: "center", gap: "28px", padding: "24px" },
    "& .say": { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "8px" },
    "& .say p": { margin: 0, fontSize: "14.5px", lineHeight: 1.5 },
    "& .streak": { display: "inline-flex", alignItems: "center", gap: "6px", marginTop: "6px", fontSize: "15px", fontWeight: 800, color: "#ffb84d" },
    "& ol": { listStyle: "none", margin: 0, padding: 0, display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: "10px" },
    "& li": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "8px",
      padding: "10px 4px 12px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container-low)",
    },
    "& li small": { fontSize: "13px", fontWeight: 700 },
    "& li img, & li .tick": { width: "44px", height: "44px", objectFit: "contain" },
    "& li .tick": { display: "grid", placeItems: "center", borderRadius: "50%", color: "#10b981", background: "color-mix(in srgb, #10b981 16%, transparent)" },
    "& li b": { fontSize: "14px", fontWeight: 800, lineHeight: 1.2, color: "var(--md-sys-color-on-surface)" },
    "& li[data-next]": { background: "#5b3fd1", "& small, & b": { color: "#fff" } },

    "& .list": { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 340px), 1fr))", gap: "12px" },
    "& .line": { display: "flex", alignItems: "center", gap: "14px", padding: "12px 16px 12px 12px" },
    "& .line strong": { flex: 1, minWidth: 0, fontSize: "15px" },
    "& .line .ico": { width: "42px", height: "42px", borderRadius: "12px" },

    "@media (max-width: 1000px)": { "& .week": { gridTemplateColumns: "minmax(0, 1fr)", gap: "18px" } },
    "@media (max-width: 560px)": {
      gap: "28px",
      "& .week": { padding: "18px" },
      "& ol": { gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "8px" },
      "& li:last-child": { gridColumn: "span 2" },
      "& h2": { fontSize: "22px" },
    },
  },
});
