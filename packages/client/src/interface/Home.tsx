import { For, Show, createMemo, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { type Channel, PublicChannelInvite } from "stoat.js";
import "./Home.css";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { IS_DEV, useClient } from "@revolt/client";
import {
  type Quest,
  type ShopBundle,
  type ShopProfile,
  claimQuest,
  fetchQuests,
  fetchShop,
  shopCheckin,
} from "@revolt/common/lib/gangio";
import { useTime } from "@revolt/i18n";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar, Button, Header } from "@revolt/ui";
import { SolidIcon, type SolidIconName } from "@revolt/ui/components/utils/SolidIcon";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ActiveNow } from "./ActivityFeed";
import { DailyCoins, useEarnText } from "./EarnCoins";
import { bundleItems, bundlePrice } from "./ShopBundles";
import { HeaderIcon } from "./common/CommonHeader";

const OFFICIAL_SERVER_ID = "01M9AM86F4VSJHW1QYPPWW9HB9";
const DAY = 86_400_000;
/** Newcomers see the first steps for this long */
const NEWCOMER = 14 * DAY;
const RECENT = 4;
const QUESTS_OPEN = "gangio:home-quests";
/** hiding the set keeps it away for a month */
const SET_HIDDEN = "gangio:home-set-hidden";
const SET_PAUSE = 30 * 86_400_000;

const QUEST_ICONS: Record<string, SolidIconName> = {
  buddy10: "users",
  chatDays4: "chat",
  voiceDays3: "headphones",
  msgs20: "chat",
  channels3: "chat",
  voice30: "headphones",
  stream15: "screen",
  friends3: "users",
  checkin5: "check",
};

/**
 * Home: today's coins, a set you don't have yet, what's going on in your
 * servers, today's quests and a few shortcuts. Friends who are around are in the side panel.
 */
export function HomePage() {
  const { t } = useLingui();
  const { openModal } = useModals();
  const navigate = useNavigate();
  const client = useClient();
  const state = useState();
  const words = useEarnText();
  const token = () => state.auth.getSession()?.token;

  // plain signals: the page is there at once and fills in, nothing waits
  const [shop, setShop] = createSignal<ShopProfile>();
  const [quests, setQuests] = createSignal<Quest[]>([]);
  const [loaded, setLoaded] = createSignal(false);
  const [busy, setBusy] = createSignal<string>();
  const [note, setNote] = createSignal<{ text: string; error?: boolean }>();
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  let gone = false;

  function load() {
    return Promise.all([
      fetchShop(token()).then((p) => !gone && setShop(p)).catch(() => {}),
      fetchQuests(token()).then((q) => !gone && setQuests(q)).catch(() => {}),
    ]).then(() => !gone && setLoaded(true));
  }
  onMount(load);
  // progress moves while the page stays open
  const timer = setInterval(() => !document.hidden && load(), 120_000);
  onCleanup(() => {
    gone = true;
    clearInterval(timer);
    clearTimeout(noteTimer);
  });

  function say(text: string, error = false) {
    setNote({ text, error });
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => setNote(), 4000);
  }

  async function earn(key: string, call: () => Promise<ShopProfile & { quests?: Quest[] }>, done: (p: ShopProfile) => string) {
    if (busy()) return;
    setBusy(key);
    try {
      const next = await call();
      setShop(next);
      if (next.quests) setQuests(next.quests);
      say(done(next));
    } catch (e) {
      say((e as Error).message, true);
    } finally {
      setBusy();
    }
  }

  // ---- the first steps of a new account
  const steps = createMemo(() => {
    const me = client().user;
    if (!me || Date.now() - +me.createdAt > NEWCOMER) return [];
    return [
      {
        icon: "camera" as const,
        text: t`Add a profile picture`,
        done: !!me.avatar,
        go: () => openModal({ type: "settings", config: "user", context: { page: "profile" } }),
      },
      {
        icon: "invite" as const,
        text: t`Add a friend`,
        done: client().users.toList().some((u) => u.relationship === "Friend"),
        go: () => openModal({ type: "add_friend", client: client() }),
      },
      {
        icon: "explore" as const,
        text: t`Join a server`,
        done: client().servers.size() > 0,
        go: () => navigate("/discover"),
      },
    ];
  });
  const stepsLeft = () => steps().filter((s) => !s.done).length;
  const stepsText = () => {
    const left = steps().length - stepsLeft();
    const all = steps().length;
    return t`${left} of ${all} done`;
  };

  // ---- a set they don't have yet: the starter one first, then another one on every visit
  const dice = Math.random();
  const set = createMemo((): ShopBundle | undefined => {
    const p = shop();
    if (!p) return;
    const sets = (p.bundles ?? []).filter((b) => b.items.length && !b.items.every((id) => p.owned.includes(id)));
    return sets.find((b) => b.id === "starter") ?? sets[Math.floor(dice * sets.length)];
  }, undefined, { equals: (a, b) => a?.id === b?.id });
  const [setHidden, setSetHidden] = createSignal(Number(localStorage.getItem(SET_HIDDEN)) > Date.now());
  const hideSet = () => {
    localStorage.setItem(SET_HIDDEN, String(Date.now() + SET_PAUSE));
    setSetHidden(true);
  };
  const piece = (b: ShopBundle, type: string) => bundleItems(shop()!, b).find((i) => i.type === type)?.image ?? undefined;

  // ---- quests stay folded until someone wants to see them
  const [open, setOpen] = createSignal(localStorage.getItem(QUESTS_OPEN) === "1");
  const toggle = () => {
    localStorage.setItem(QUESTS_OPEN, open() ? "0" : "1");
    setOpen(!open());
  };
  const ready = () => today().find((q) => q.done && !q.claimed);
  const questsText = () => {
    const left = today().filter((q) => q.claimed).length;
    const all = today().length;
    return t`${left} of ${all} done`;
  };
  const claim = (q: Quest) => earn("q:" + q.id, () => claimQuest(token(), q.id), (p) => words.questDone(p.coins ?? q.coins));

  const claimText = (next: number) => t`Claim +${next}`;
  const today = () => quests().filter((q) => q.period === "daily").slice(0, 3);

  // ---- channels to go back to: new messages first, then the latest
  const recent = createMemo(() => {
    const n = state.notifications;
    const list = client()
      .channels.toList()
      .filter((c) => c.server && c.type === "TextChannel" && c.lastMessageId && !n.isMuted(c) && c.havePermission("ViewChannel"));
    return list
      .sort(
        (a, b) =>
          Number(!!b.mentions?.size) - Number(!!a.mentions?.size) ||
          Number(b.unread) - Number(a.unread) ||
          +b.updatedAt - +a.updatedAt,
      )
      .slice(0, RECENT);
  });

  // ---- the official server: go there, or offer to join it
  const [opening, setOpening] = createSignal(false);
  async function joinOfficial() {
    if (opening()) return;
    setOpening(true);
    try {
      // the invite is set in the admin panel (Onboarding)
      const code = await fetch("/api/news/public/onboarding")
        .then((r) => r.json())
        .then((d: { invite?: string | null }) => d.invite || "gangio")
        .catch(() => "gangio");
      const invite = await client().api.get(`/invites/${code}`);
      openModal({ type: "invite", invite: PublicChannelInvite.from(client(), invite) });
    } catch {
      say(t`Invite unavailable. Try again.`, true);
    } finally {
      setOpening(false);
    }
  }

  const greeting = () => {
    const name = client().user?.displayName ?? "";
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 12) return t`Good morning, ${name}`;
    if (hour >= 12 && hour < 18) return t`Good afternoon, ${name}`;
    return t`Good evening, ${name}`;
  };

  return (
    <div class="gangio-home">
      <div class="home-center">
        <Header placement="primary">
          <HeaderIcon>
            <SolidIcon name="home" size={20} />
          </HeaderIcon>
          <Trans>Home</Trans>
        </Header>
        <div class="home-viewport">
          <div class="home-board">
            <h1>{greeting()}</h1>

            <Show when={loaded()} fallback={<div class="home-wait" />}>
              <Show when={shop()?.can_checkin}>
                <DailyCoins
                  plain
                  p={shop()!}
                  do={{
                    busy: busy(),
                    claimText: words.claimText(shop()!),
                    streakText: words.streakText(shop()!),
                    onCheckin: () => earn("checkin", () => shopCheckin(token()), words.checkinDone),
                  }}
                />
              </Show>
              <Show when={stepsLeft()}>
                <section class="home-steps">
                  <header>
                    <strong>
                      <Trans>Get started</Trans>
                    </strong>
                    <span>{stepsText()}</span>
                  </header>
                  <For each={steps()}>
                    {(s) => (
                      <button type="button" disabled={s.done} onClick={s.go}>
                        <SolidIcon name={s.done ? "check" : s.icon} size={20} />
                        {s.text}
                      </button>
                    )}
                  </For>
                </section>
              </Show>
              <Show when={!stepsLeft() && !setHidden() && set()} keyed>
                {(b) => (
                  <div class="home-offer">
                    <button type="button" class="home-set" onClick={() => navigate(`/shop/${b.id}`)}>
                      <Show when={piece(b, "nameplate")}>{(src) => <Plate src={src()} />}</Show>
                      <Avatar size={84} src={client().user?.animatedAvatarURL} fallback={client().user?.displayName} frame={piece(b, "frame")} />
                      <span class="txt">
                        <strong>{b.name}</strong>
                        <Show when={b.tagline}>
                          <span>{b.tagline}</span>
                        </Show>
                        <b>
                          <GangCoin size={16} /> {bundlePrice(shop()!, b).toLocaleString()}
                        </b>
                      </span>
                      <span class="go">
                        <Trans>See the set</Trans>
                      </span>
                    </button>
                    <button type="button" class="hide" aria-label={t`Hide`} onClick={hideSet}>
                      <Symbol size={18}>close</Symbol>
                    </button>
                  </div>
                )}
              </Show>
            </Show>

            <Show when={recent().length}>
              <section>
                <h2>
                  <Trans>Jump back in</Trans>
                </h2>
                <div class="home-recent">
                  <For each={recent()}>{(c) => <Recent channel={c} onOpen={() => navigate(c.path)} />}</For>
                </div>
              </section>
            </Show>

            <Show when={today().length}>
              <section class="home-daily" data-open={open() ? "" : undefined}>
                <div class="bar-row">
                  <button type="button" class="fold" aria-expanded={open()} aria-controls="home-daily" onClick={toggle}>
                    <span class="icons" aria-hidden="true">
                      <For each={today()}>
                        {(q) => (
                          <i data-done={q.claimed ? "" : undefined} data-ready={q.done && !q.claimed ? "" : undefined}>
                            <SolidIcon name={q.claimed ? "check" : (QUEST_ICONS[q.id] ?? "flag")} size={18} />
                          </i>
                        )}
                      </For>
                    </span>
                    <span class="txt">
                      <strong>
                        <Trans>Daily quests</Trans>
                      </strong>
                      <span>{questsText()}</span>
                    </span>
                  </button>
                  <Show when={!open() && ready()}>
                    {(q) => (
                      <button type="button" class="claim" disabled={!!busy()} onClick={() => claim(q())}>
                        <GangCoin size={16} /> {claimText(q().coins)}
                      </button>
                    )}
                  </Show>
                  <span class="arrow" aria-hidden="true">
                    <Symbol size={22}>expand_more</Symbol>
                  </span>
                </div>
                <Show when={open()}>
                  <ul id="home-daily">
                    <For each={today()}>
                      {(q) => (
                        <li data-done={q.claimed ? "" : undefined}>
                          <i>
                            <SolidIcon name={q.claimed ? "check" : (QUEST_ICONS[q.id] ?? "flag")} size={18} />
                          </i>
                          <span class="txt">
                            <strong>{words.questText(q)}</strong>
                            <span class="bar" aria-hidden="true">
                              <u style={{ width: `${Math.min(100, (q.progress / Math.max(1, q.goal)) * 100)}%` }} />
                            </span>
                          </span>
                          <span class="count">
                            {Math.min(q.progress, q.goal)}/{q.goal}
                          </span>
                          <Show
                            when={q.done && !q.claimed}
                            fallback={
                              <span class="coins">
                                <GangCoin size={16} /> {q.coins}
                              </span>
                            }
                          >
                            <button type="button" class="claim" disabled={!!busy()} onClick={() => claim(q)}>
                              <GangCoin size={16} /> {claimText(q.coins)}
                            </button>
                          </Show>
                        </li>
                      )}
                    </For>
                    <li>
                      <button type="button" class="all" onClick={() => navigate("/shop?tab=earn")}>
                        <Trans>See all</Trans>
                      </button>
                    </li>
                  </ul>
                </Show>
              </section>
            </Show>

            <nav class="home-row">
              <button type="button" onClick={() => openModal({ type: "create_group_or_server", client: client()! })}>
                <SolidIcon name="plus" size={18} />
                <Trans>Create</Trans>
              </button>
              <button type="button" onClick={() => openModal({ type: "settings", config: "user", context: { page: "referrals" } })}>
                <SolidIcon name="invite" size={18} />
                <Trans>Invite friends</Trans>
              </button>
              <button type="button" onClick={() => navigate("/discover")}>
                <SolidIcon name="explore" size={18} />
                <Trans>Discover</Trans>
              </button>
              <Show when={!client().servers.get(OFFICIAL_SERVER_ID)}>
                <button type="button" disabled={opening()} onClick={joinOfficial}>
                  <SolidIcon name="verified" size={18} />
                  <Trans>Official server</Trans>
                </button>
              </Show>
            </nav>
            <Show when={IS_DEV}>
              <Button onPress={() => navigate("/dev")}>
                <Trans>Open Development Page</Trans>
              </Button>
            </Show>
          </div>
        </div>
        <div class="home-note" role="status" data-error={note()?.error ? "" : undefined} data-open={note() ? "" : undefined}>
          {note()?.text}
        </div>
      </div>
      <aside class="home-live" data-activity-panel="">
        <ActiveNow />
      </aside>
    </div>
  );
}

function Recent(props: { channel: Channel; onOpen: () => void }) {
  const dayjs = useTime();
  const server = () => props.channel.server!;
  return (
    <button type="button" onClick={() => props.onOpen()} data-unread={props.channel.unread ? "" : undefined}>
      <Avatar size={36} src={server().animatedIconURL} fallback={server().name} shape="rounded-square" />
      <span class="txt">
        <strong>{props.channel.name}</strong>
        <span>
          {server().name} · {dayjs(props.channel.updatedAt).fromNow()}
        </span>
      </span>
      <Show when={props.channel.unread}>
        <i data-mention={props.channel.mentions?.size ? "" : undefined} />
      </Show>
    </button>
  );
}

/** The set's nameplate, moving behind the card */
function Plate(props: { src: string }) {
  let video!: HTMLVideoElement;
  onMount(() => !matchMedia("(prefers-reduced-motion: reduce)").matches && video?.play().catch(() => {}));
  return (
    <Show when={props.src.endsWith(".webm")} fallback={<img class="plate" src={props.src} alt="" />}>
      <video ref={video} class="plate" src={props.src} muted loop playsinline preload="metadata" disablepictureinpicture />
    </Show>
  );
}
