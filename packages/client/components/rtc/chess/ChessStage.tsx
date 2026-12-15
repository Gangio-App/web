import { For, Match, Show, Switch, createEffect, createMemo, createSignal, on } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Chess } from "chess.js";
import { Channel } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  type ChessGame,
  type ChessTournament,
  chessAnswer,
  chessChallenge,
  chessDraw,
  chessLeaderboard,
  chessMove,
  chessRatings,
  chessResign,
  chessTournamentCancel,
  chessTournamentCreate,
  chessTournamentJoin,
  chessTournamentStart,
} from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Board, Piece } from "./Board";
import { confetti, sounds } from "./effects";
import type { ChessLive } from "./live";

type Tab = "play" | "leaderboard" | "tournament";
const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 } as const;

/**
 * Chess in a voice channel: play people in the call, watch the other boards,
 * climb the leaderboard and run knockout tournaments.
 */
export default function ChessStage(props: { channel: Channel; live: ChessLive }) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  const selfId = () => client().user?.id ?? "";
  const [tab, setTab] = createSignal<Tab>("play");
  const [picked, setPicked] = createSignal<string>();
  const [error, setError] = createSignal<string>();
  const [busy, setBusy] = createSignal(false);

  const games = () => Object.values(props.live.games());
  const byTime = (a: ChessGame, b: ChessGame) => +new Date(b.updated_at) - +new Date(a.updated_at);
  const active = () => games().filter((g) => g.status === "active").sort(byTime);
  const pending = () => games().filter((g) => g.status === "pending");
  const finished = () => games().filter((g) => g.status === "done").sort(byTime);
  const plays = (g: ChessGame) => g.white === selfId() || g.black === selfId();

  /** The board on show: the one picked, else our own game, else the latest */
  const game = createMemo(() => {
    const p = picked() && props.live.games()[picked()!];
    if (p && p.status !== "pending" && p.status !== "cancelled") return p;
    return active().find(plays) ?? active()[0] ?? finished()[0];
  });

  // jump to our game when one starts
  createEffect(
    on(
      () => active().find(plays)?.id,
      (id) => id && setPicked(id),
    ),
  );

  const replay = createMemo(() => {
    const c = new Chess();
    for (const m of game()?.moves ?? []) {
      try {
        c.move(m);
      } catch {
        break;
      }
    }
    return c;
  });
  const lastMove = () => {
    const h = replay().history({ verbose: true });
    const m = h[h.length - 1];
    return m ? { from: m.from, to: m.to } : undefined;
  };

  const myColor = () => {
    const g = game();
    if (!g) return;
    return g.white === selfId() ? "w" : g.black === selfId() ? "b" : undefined;
  };
  const turn = () => (game() ? new Chess(game()!.fen).turn() : "w");
  const canMove = () => (game()?.status === "active" && myColor() === turn() ? myColor() : undefined);

  const players = createMemo(() => [...new Set(games().flatMap((g) => [g.white, g.black, g.challenger, g.opponent]).filter(Boolean) as string[])]);
  // plain signals, not resources: a resource would suspend and blank the board
  const [ratingMap, setRatingMap] = createSignal<Record<string, number>>({});
  const ratings = ratingMap;
  const loadRatings = (ids: string) => {
    if (!ids) return;
    chessRatings(token(), ids.split(","))
      .then((r) => setRatingMap((old) => ({ ...old, ...r })))
      .catch(() => {});
  };
  createEffect(on(() => players().join(","), loadRatings));
  createEffect(on(() => finished().length, () => loadRatings(players().join(",")), { defer: true }));

  const [panelOpen, setPanelOpen] = createSignal(localStorage.getItem("gangio:chess-panel") !== "closed");
  const togglePanel = () => {
    const next = !panelOpen();
    setPanelOpen(next);
    localStorage.setItem("gangio:chess-panel", next ? "open" : "closed");
  };
  let boardBox: HTMLDivElement | undefined;

  // a game starting or ending on the board we watch
  createEffect(
    on(
      () => [game()?.id, game()?.status] as const,
      ([id, status], prev) => {
        if (!prev || prev[0] !== id) return;
        const g = game();
        if (!g) return;
        if (prev[1] === "pending" && status === "active") sounds.start();
        if (prev[1] === "active" && status === "done") {
          const won = (g.result === "1-0" && g.white === selfId()) || (g.result === "0-1" && g.black === selfId());
          const lost = (g.result === "1-0" && g.black === selfId()) || (g.result === "0-1" && g.white === selfId());
          if (g.result === "1/2-1/2") sounds.draw();
          else if (lost) sounds.lose();
          else {
            sounds.win();
            if (boardBox && (won || !plays(g))) confetti(boardBox);
          }
        }
      },
    ),
  );

  const name = (id: string | null | undefined) => {
    if (!id) return "…";
    const member = props.channel.server ? client().serverMembers.getByKey({ server: props.channel.server.id, user: id }) : undefined;
    const user = client().users.get(id);
    return member?.displayName ?? user?.displayName ?? user?.username ?? "…";
  };
  const avatar = (id: string | null | undefined) => (id ? client().users.get(id)?.animatedAvatarURL : undefined);

  async function run(fn: () => Promise<unknown>) {
    setError(undefined);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : t`Something went wrong`);
    } finally {
      setBusy(false);
    }
  }

  function move(from: string, to: string, promotion?: string) {
    const g = game();
    if (!g) return;
    // show it straight away, the server answers with the real board
    const c = new Chess(g.fen);
    try {
      const m = c.move({ from, to, promotion });
      props.live.upsert({ ...g, fen: c.fen(), moves: [...g.moves, m.san], draw_offer: null });
    } catch {
      return;
    }
    chessMove(token(), g.id, from, to, promotion)
      .then(props.live.upsert)
      .catch((e) => {
        setError(e instanceof Error ? e.message : String(e));
        props.live.reload();
      });
  }

  /** Material each side has taken, for the bars above and below the board */
  const taken = (color: "w" | "b") => {
    const counts = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
    const left = { ...counts, p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
    for (const row of new Chess(game()?.fen).board()) for (const p of row) if (p && p.color !== color) left[p.type]++;
    const out: (keyof typeof VALUES)[] = [];
    for (const k of ["q", "r", "b", "n", "p"] as const) for (let i = left[k]; i < counts[k]; i++) out.push(k);
    return out;
  };
  const material = (color: "w" | "b") => {
    const sum = (c: "w" | "b") => taken(c).reduce((s, k) => s + VALUES[k], 0);
    return sum(color) - sum(color === "w" ? "b" : "w");
  };

  const top = () => (myColor() === "b" ? "w" : "b");
  const bottom = () => (top() === "w" ? "b" : "w");
  const playerOf = (c: "w" | "b") => (c === "w" ? game()?.white : game()?.black);

  function resultText(g: ChessGame) {
    const winner = g.result === "1-0" ? g.white : g.result === "0-1" ? g.black : null;
    switch (g.reason) {
      case "checkmate":
        return t`Checkmate. ${name(winner)} wins`;
      case "resign":
        return t`${name(winner === g.white ? g.black : g.white)} resigned. ${name(winner)} wins`;
      case "stalemate":
        return t`Stalemate, it's a draw`;
      case "agreed":
        return t`Draw agreed`;
      case "repetition":
        return t`Draw by repetition`;
      case "insufficient":
        return t`Draw, not enough pieces to mate`;
      case "fifty_moves":
        return t`Draw by the 50-move rule`;
      default:
        return t`Game over`;
    }
  }

  const PlayerBar = (p: { color: "w" | "b" }) => {
    const id = () => playerOf(p.color);
    const change = () => game()?.elo_change?.[p.color === "w" ? "white" : "black"];
    return (
      <Bar data-turn={game()?.status === "active" && turn() === p.color ? "" : undefined}>
        <Avatar id={id()} url={avatar(id())} name={name(id())} />
        <span class="who">
          <strong>{name(id())}</strong>
          <span class="elo">
            {ratings()?.[id() ?? ""] ?? 1200}
            <Show when={change()}>
              {(c) => <em data-up={c() > 0 ? "" : undefined}>{c() > 0 ? `+${c()}` : c()}</em>}
            </Show>
          </span>
        </span>
        <span class="taken">
          <For each={taken(p.color)}>{(k) => <Piece type={k} color={p.color === "w" ? "b" : "w"} class="mini" />}</For>
          <Show when={material(p.color) > 0}>
            <span class="plus">+{material(p.color)}</span>
          </Show>
        </span>
        <Show when={game()?.status === "active" && turn() === p.color}>
          <span class="clock">
            <Trans>To move</Trans>
          </span>
        </Show>
      </Bar>
    );
  };

  return (
    <Wrap>
      <div class="boardSide">
        <Show
          when={game()}
          fallback={
            <div class="empty">
              <Symbol size={40}>chess</Symbol>
              <strong>
                <Trans>No games yet</Trans>
              </strong>
              <span>
                <Trans>Challenge someone in the call to start playing.</Trans>
              </span>
            </div>
          }
        >
          {(g) => (
            <div class="column">
              <PlayerBar color={top()} />
              <div class="board" ref={boardBox}>
                <Board fen={g().fen} orientation={myColor() ?? "w"} canMove={canMove()} lastMove={lastMove()} onMove={move} />
                <Show when={g().status === "done"}>
                  <div class="over">
                    <Symbol size={28}>{g().result === "1/2-1/2" ? "handshake" : "trophy"}</Symbol>
                    <strong>{resultText(g())}</strong>
                  </div>
                </Show>
              </div>
              <PlayerBar color={bottom()} />
            </div>
          )}
        </Show>
      </div>

      <button
        type="button"
        class="panelToggle"
        data-open={panelOpen() ? "" : undefined}
        aria-label={panelOpen() ? t`Hide the chess panel` : t`Show the chess panel`}
        onClick={togglePanel}
      >
        <Symbol size={20}>{panelOpen() ? "right_panel_close" : "right_panel_open"}</Symbol>
        <Show when={!panelOpen() && pending().some((g) => g.opponent === selfId())}>
          <span class="dot" />
        </Show>
      </button>

      <Side data-open={panelOpen() ? "" : undefined}>
        <nav>
          <button type="button" data-on={tab() === "play" ? "" : undefined} onClick={() => setTab("play")}>
            <Symbol size={18}>chess</Symbol>
            <Trans>Play</Trans>
          </button>
          <button type="button" data-on={tab() === "leaderboard" ? "" : undefined} onClick={() => setTab("leaderboard")}>
            <Symbol size={18}>leaderboard</Symbol>
            <Trans>Leaderboard</Trans>
          </button>
          <Show when={props.channel.server}>
            <button type="button" data-on={tab() === "tournament" ? "" : undefined} onClick={() => setTab("tournament")}>
              <Symbol size={18}>trophy</Symbol>
              <Trans>Tournament</Trans>
            </button>
          </Show>
        </nav>

        <Show when={error()}>
          <div class="error" onClick={() => setError(undefined)}>
            {error()}
          </div>
        </Show>

        <div class="scroll">
          <Switch>
            <Match when={tab() === "play"}>
              {/* the game on the board */}
              <Show when={game()}>
                {(g) => (
                  <section>
                    <Show when={g().tournament}>
                      <span class="label">
                        <Trans>Tournament game, round {(g().round ?? 0) + 1}</Trans>
                      </span>
                    </Show>
                    <Moves moves={g().moves} />
                    <Show when={g().status === "active" && plays(g())}>
                      <Switch>
                        <Match when={g().draw_offer && g().draw_offer !== selfId()}>
                          <div class="offer">
                            <span>
                              <Trans>{name(g().draw_offer)} offers a draw</Trans>
                            </span>
                            <div class="row">
                              <button type="button" class="ghost" disabled={busy()} onClick={() => run(async () => props.live.upsert(await chessDraw(token(), g().id, false)))}>
                                <Trans>Keep playing</Trans>
                              </button>
                              <button type="button" class="primary" disabled={busy()} onClick={() => run(async () => props.live.upsert(await chessDraw(token(), g().id, true)))}>
                                <Trans>Accept draw</Trans>
                              </button>
                            </div>
                          </div>
                        </Match>
                        <Match when={true}>
                          <div class="row">
                            <button
                              type="button"
                              class="ghost"
                              disabled={busy() || g().draw_offer === selfId()}
                              onClick={() => run(async () => props.live.upsert(await chessDraw(token(), g().id)))}
                            >
                              <Symbol size={18}>handshake</Symbol>
                              {g().draw_offer === selfId() ? t`Draw offered` : t`Offer a draw`}
                            </button>
                            <button
                              type="button"
                              class="danger"
                              disabled={busy()}
                              onClick={() => run(async () => props.live.upsert(await chessResign(token(), g().id)))}
                            >
                              <Symbol size={18}>flag</Symbol>
                              <Trans>Resign</Trans>
                            </button>
                          </div>
                        </Match>
                      </Switch>
                    </Show>
                  </section>
                )}
              </Show>

              {/* challenges */}
              <Show when={pending().length}>
                <section>
                  <span class="label">
                    <Trans>Challenges</Trans>
                  </span>
                  <For each={pending()}>
                    {(g) => (
                      <div class="item">
                        <Avatar id={g.challenger} url={avatar(g.challenger)} name={name(g.challenger)} />
                        <span class="text">
                          <Switch>
                            <Match when={g.opponent === selfId()}>
                              <Trans>{name(g.challenger)} challenged you</Trans>
                            </Match>
                            <Match when={g.challenger === selfId()}>
                              <Trans>Waiting for {name(g.opponent)}</Trans>
                            </Match>
                            <Match when={true}>
                              <Trans>
                                {name(g.challenger)} vs {name(g.opponent)}
                              </Trans>
                            </Match>
                          </Switch>
                        </span>
                        <Show when={g.opponent === selfId()}>
                          <button type="button" class="small primary" disabled={busy()} onClick={() => run(async () => props.live.upsert(await chessAnswer(token(), g.id, true)))}>
                            <Trans>Play</Trans>
                          </button>
                        </Show>
                        <Show when={g.opponent === selfId() || g.challenger === selfId()}>
                          <button
                            type="button"
                            class="small ghost"
                            aria-label={t`Decline`}
                            disabled={busy()}
                            onClick={() => run(async () => props.live.upsert(await chessAnswer(token(), g.id, false)))}
                          >
                            <Symbol size={16}>close</Symbol>
                          </button>
                        </Show>
                      </div>
                    )}
                  </For>
                </section>
              </Show>

              {/* people in the call */}
              <section>
                <span class="label">
                  <Trans>Challenge someone in the call</Trans>
                </span>
                <For
                  each={[...props.channel.voiceParticipants.keys()].filter((id) => id !== selfId())}
                  fallback={
                    <span class="muted">
                      <Trans>Nobody else is here yet.</Trans>
                    </span>
                  }
                >
                  {(id) => {
                    const waiting = () => pending().some((g) => g.challenger === selfId() && g.opponent === id);
                    return (
                      <div class="item">
                        <Avatar id={id} url={avatar(id)} name={name(id)} />
                        <span class="text">
                          <strong>{name(id)}</strong>
                          <span class="muted">{ratings()?.[id] ?? ""}</span>
                        </span>
                        <button
                          type="button"
                          class="small primary"
                          disabled={busy() || waiting()}
                          onClick={() => run(async () => props.live.upsert(await chessChallenge(token(), props.channel.id, id)))}
                        >
                          <Symbol size={16}>swords</Symbol>
                          {waiting() ? t`Sent` : t`Challenge`}
                        </button>
                      </div>
                    );
                  }}
                </For>
              </section>

              {/* other boards */}
              <Show when={active().length + finished().length > 0}>
                <section>
                  <span class="label">
                    <Trans>Games here</Trans>
                  </span>
                  <For each={[...active(), ...finished()]}>
                    {(g) => (
                      <button type="button" class="game" data-on={game()?.id === g.id ? "" : undefined} onClick={() => setPicked(g.id)}>
                        <span class="dotLive" data-live={g.status === "active" ? "" : undefined} />
                        <span class="text">
                          {name(g.white)} – {name(g.black)}
                        </span>
                        <span class="muted">{g.status === "active" ? t`${g.moves.length} moves` : (g.result ?? "")}</span>
                      </button>
                    )}
                  </For>
                </section>
              </Show>
            </Match>

            <Match when={tab() === "leaderboard"}>
              <Leaderboard serverId={props.channel.server?.id} name={name} avatar={avatar} token={token()} />
            </Match>

            <Match when={tab() === "tournament"}>
              <Tournament
                channel={props.channel}
                live={props.live}
                token={token()}
                selfId={selfId()}
                name={name}
                busy={busy()}
                run={run}
                watch={(id) => {
                  setPicked(id);
                  setTab("play");
                }}
              />
            </Match>
          </Switch>
        </div>
      </Side>
    </Wrap>
  );
}

function Avatar(props: { id?: string | null; url?: string; name: string }) {
  return (
    <span class="avatar">
      <Show when={props.url} fallback={<span>{props.name.slice(0, 1).toUpperCase()}</span>}>
        <img src={props.url} alt="" />
      </Show>
    </span>
  );
}

/** Moves in pairs, newest in view */
function Moves(props: { moves: string[] }) {
  let list!: HTMLDivElement;
  const pairs = () => {
    const out: [string, string | undefined][] = [];
    for (let i = 0; i < props.moves.length; i += 2) out.push([props.moves[i], props.moves[i + 1]]);
    return out;
  };
  createEffect(on(() => props.moves.length, () => list && (list.scrollTop = list.scrollHeight)));
  return (
    <div class="moves" ref={list}>
      <For
        each={pairs()}
        fallback={
          <span class="muted">
            <Trans>White moves first.</Trans>
          </span>
        }
      >
        {([w, b], i) => (
          <>
            <span class="n">{i() + 1}.</span>
            <span>{w}</span>
            <span>{b ?? ""}</span>
          </>
        )}
      </For>
    </div>
  );
}

function Leaderboard(props: {
  serverId?: string;
  token?: string;
  name: (id: string) => string;
  avatar: (id: string) => string | undefined;
}) {
  const [scope, setScope] = createSignal<"server" | "all">(props.serverId ? "server" : "all");
  const [data, setData] = createSignal<Awaited<ReturnType<typeof chessLeaderboard>>>();
  createEffect(
    on(scope, (s) => {
      chessLeaderboard(props.token, s === "server" ? props.serverId : undefined)
        .then(setData)
        .catch(() => {});
    }),
  );
  return (
    <section>
      <Show when={props.serverId}>
        <div class="seg">
          <button type="button" data-on={scope() === "server" ? "" : undefined} onClick={() => setScope("server")}>
            <Trans>This server</Trans>
          </button>
          <button type="button" data-on={scope() === "all" ? "" : undefined} onClick={() => setScope("all")}>
            <Trans>Everyone</Trans>
          </button>
        </div>
      </Show>
      <Show when={data()}>
        {(d) => (
          <>
            <div class="me">
              <div>
                <strong>{d().me.elo}</strong>
                <span>
                  <Trans>Your rating</Trans>
                </span>
              </div>
              <div>
                <strong>{d().me.rank ? `#${d().me.rank}` : "–"}</strong>
                <span>
                  <Trans>Rank</Trans>
                </span>
              </div>
              <div>
                <strong>
                  {d().me.wins}/{d().me.draws}/{d().me.losses}
                </strong>
                <span>
                  <Trans>W/D/L</Trans>
                </span>
              </div>
            </div>
            <For
              each={d().top}
              fallback={
                <span class="muted">
                  <Trans>Nobody has finished a game yet.</Trans>
                </span>
              }
            >
              {(r, i) => (
                <div class="item rankRow" data-podium={i() < 3 ? String(i() + 1) : undefined}>
                  <span class="pos">{i() + 1}</span>
                  <Avatar id={r.id} url={props.avatar(r.id)} name={r.name} />
                  <span class="text">
                    <strong>{props.name(r.id) === "…" ? r.name : props.name(r.id)}</strong>
                    <span class="muted">
                      <Trans>
                        {r.wins}W {r.draws}D {r.losses}L
                      </Trans>
                    </span>
                  </span>
                  <span class="rating">{r.elo}</span>
                </div>
              )}
            </For>
          </>
        )}
      </Show>
    </section>
  );
}

function Tournament(props: {
  channel: Channel;
  live: ChessLive;
  token?: string;
  selfId: string;
  name: (id: string | null) => string;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  watch: (game: string) => void;
}) {
  const { t } = useLingui();
  const [title, setTitle] = createSignal("");
  const [size, setSize] = createSignal(8);
  const current = () =>
    Object.values(props.live.tournaments())
      .filter((x) => x.status !== "cancelled")
      .sort((a, b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0))[0] as ChessTournament | undefined;
  const canHost = () => props.channel.server?.havePermission("ManageServer");
  const open = () => current() && current()!.status !== "done";

  function roundName(i: number, total: number) {
    const left = total - i;
    if (left === 1) return t`Final`;
    if (left === 2) return t`Semi-finals`;
    if (left === 3) return t`Quarter-finals`;
    return t`Round ${i + 1}`;
  }

  return (
    <>
      <Show when={current()}>
        {(tour) => (
          <section>
            <div class="tourHead">
              <Symbol size={22}>trophy</Symbol>
              <span class="text">
                <strong>{tour().name}</strong>
                <span class="muted">
                  <Switch>
                    <Match when={tour().status === "open"}>
                      <Trans>
                        Signing up · {tour().players.length}/{tour().size} players
                      </Trans>
                    </Match>
                    <Match when={tour().status === "running"}>
                      <Trans>In progress · {tour().players.length} players</Trans>
                    </Match>
                    <Match when={tour().status === "done"}>
                      <Trans>Finished</Trans>
                    </Match>
                  </Switch>
                </span>
              </span>
            </div>

            <Show when={tour().status === "done" && tour().winner}>
              <div class="champion">
                <Symbol size={20}>trophy</Symbol>
                <Trans>{props.name(tour().winner)} won the tournament</Trans>
              </div>
            </Show>

            <Show when={tour().status === "open"}>
              <div class="chips">
                <For
                  each={tour().players}
                  fallback={
                    <span class="muted">
                      <Trans>Nobody has joined yet.</Trans>
                    </span>
                  }
                >
                  {(id) => <span class="chip">{props.name(id)}</span>}
                </For>
              </div>
              <div class="row">
                <Show
                  when={tour().players.includes(props.selfId)}
                  fallback={
                    <button
                      type="button"
                      class="primary"
                      disabled={props.busy || tour().players.length >= tour().size}
                      onClick={() => props.run(async () => props.live.upsertTournament(await chessTournamentJoin(props.token, tour().id)))}
                    >
                      <Trans>Join</Trans>
                    </button>
                  }
                >
                  <button type="button" class="ghost" disabled={props.busy} onClick={() => props.run(async () => props.live.upsertTournament(await chessTournamentJoin(props.token, tour().id, true)))}>
                    <Trans>Leave</Trans>
                  </button>
                </Show>
                <Show when={tour().host === props.selfId}>
                  <button
                    type="button"
                    class="primary"
                    disabled={props.busy || tour().players.length < 3}
                    title={tour().players.length < 3 ? t`You need at least 3 players` : undefined}
                    onClick={() => props.run(async () => props.live.upsertTournament(await chessTournamentStart(props.token, tour().id)))}
                  >
                    <Trans>Start</Trans>
                  </button>
                </Show>
              </div>
            </Show>

            <Show when={tour().rounds.length}>
              <div class="bracket">
                <For each={tour().rounds}>
                  {(round, r) => (
                    <div class="round">
                      <span class="label">{roundName(r(), Math.ceil(Math.log2(Math.max(2, tour().players.length))))}</span>
                      <For each={round}>
                        {(m) => (
                          <div class="match">
                            <span data-won={m.winner === m.a ? "" : undefined} data-lost={m.winner && m.winner !== m.a ? "" : undefined}>
                              {props.name(m.a)}
                            </span>
                            <span data-won={m.b && m.winner === m.b ? "" : undefined} data-lost={m.winner && m.winner !== m.b ? "" : undefined}>
                              {m.b ? props.name(m.b) : t`Bye`}
                            </span>
                            <Show when={m.game && !m.winner}>
                              <button type="button" class="watch" onClick={() => props.watch(m.game!)}>
                                <Symbol size={14}>visibility</Symbol>
                                <Trans>Watch</Trans>
                              </button>
                            </Show>
                          </div>
                        )}
                      </For>
                    </div>
                  )}
                </For>
              </div>
            </Show>

            <Show when={open() && tour().host === props.selfId}>
              <button type="button" class="link" disabled={props.busy} onClick={() => props.run(async () => props.live.upsertTournament(await chessTournamentCancel(props.token, tour().id)))}>
                <Trans>Cancel the tournament</Trans>
              </button>
            </Show>
          </section>
        )}
      </Show>

      <Show when={!open()}>
        <section>
          <Show
            when={canHost()}
            fallback={
              <span class="muted">
                <Trans>No tournament right now. People who can manage this server can start one.</Trans>
              </span>
            }
          >
            <span class="label">
              <Trans>New tournament</Trans>
            </span>
            <input class="input" maxLength={40} placeholder={t`Friday night knockout`} value={title()} onInput={(e) => setTitle(e.currentTarget.value)} />
            <div class="seg">
              <For each={[4, 8, 16]}>
                {(n) => (
                  <button type="button" data-on={size() === n ? "" : undefined} onClick={() => setSize(n)}>
                    <Trans>{n} players</Trans>
                  </button>
                )}
              </For>
            </div>
            <span class="muted">
              <Trans>Knockout: winners go through, draws are replayed with colours swapped. Everyone plays here in the call.</Trans>
            </span>
            <button
              type="button"
              class="primary"
              disabled={props.busy}
              onClick={() => props.run(async () => props.live.upsertTournament(await chessTournamentCreate(props.token, props.channel.id, title() || t`Chess tournament`, size())))}
            >
              <Symbol size={18}>trophy</Symbol>
              <Trans>Open sign-ups</Trans>
            </button>
          </Show>
        </section>
      </Show>
    </>
  );
}

const Wrap = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    display: "flex",
    gap: "var(--gap-md)",
    containerType: "inline-size",
    "& .panelToggle": {
      position: "absolute",
      top: "6px",
      right: "6px",
      zIndex: 3,
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
    "& .panelToggle .dot": {
      position: "absolute",
      top: "5px",
      right: "5px",
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: "#e5484d",
    },
    "& .boardSide": {
      flex: 1,
      minWidth: 0,
      containerType: "size",
      display: "grid",
      placeItems: "center",
    },
    "& .column": {
      width: "min(100cqw, calc(100cqh - 104px))",
      display: "flex",
      flexDirection: "column",
      gap: "8px",
    },
    "& .board": { position: "relative" },
    "& .over": {
      position: "absolute",
      left: "50%",
      top: "50%",
      transform: "translate(-50%, -50%)",
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "12px 18px",
      borderRadius: "14px",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      boxShadow: "0 16px 40px -12px rgba(0,0,0,0.6)",
      animation: "gangioPopIn 0.3s cubic-bezier(.34,1.56,.64,1)",
      whiteSpace: "nowrap",
      "& .material-symbols-outlined": { color: "var(--md-sys-color-primary)" },
    },
    "& .empty": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      textAlign: "center",
      color: "var(--md-sys-color-on-surface-variant)",
      "& strong": { color: "var(--md-sys-color-on-surface)", fontSize: "16px" },
    },
    "& .avatar": {
      flexShrink: 0,
      width: "30px",
      height: "30px",
      borderRadius: "50%",
      overflow: "hidden",
      display: "grid",
      placeItems: "center",
      fontWeight: 800,
      fontSize: "13px",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      "& img": { width: "100%", height: "100%", objectFit: "cover" },
    },
  },
});

const Bar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    height: "44px",
    padding: "0 10px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container)",
    transition: "box-shadow 0.2s",
    "&[data-turn]": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& .who": { display: "flex", flexDirection: "column", minWidth: 0, lineHeight: 1.15 },
    "& .who strong": { fontSize: "14px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "var(--md-sys-color-on-surface)" },
    "& .elo": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)", display: "flex", gap: "6px" },
    "& .elo em": { fontStyle: "normal", fontWeight: 800, color: "#e5484d" },
    "& .elo em[data-up]": { color: "#10b981" },
    "& .taken": { flex: 1, display: "flex", alignItems: "center", flexWrap: "wrap", minWidth: 0, height: "20px", overflow: "hidden" },
    "& .taken .mini": { position: "relative", inset: "auto", width: "16px", height: "16px", marginRight: "-3px" },
    "& .plus": { marginLeft: "8px", fontSize: "12px", fontWeight: 800, color: "var(--md-sys-color-on-surface-variant)" },
    "& .clock": {
      padding: "3px 10px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
  },
});

const Side = styled("div", {
  base: {
    flexShrink: 0,
    width: "280px",
    display: "none",
    "&[data-open]": { display: "flex" },
    // narrow call: the panel floats over the board instead of squeezing it
    "@container (max-width: 640px)": {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      zIndex: 2,
      boxShadow: "-12px 0 32px -12px rgba(0, 0, 0, 0.6)",
    },
    flexDirection: "column",
    borderRadius: "16px",
    overflow: "hidden",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",

    "& nav": { display: "flex", gap: "2px", padding: "8px 48px 8px 8px" },
    "& nav button": {
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "5px",
      height: "34px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "var(--md-sys-color-surface-container-high)", color: "var(--md-sys-color-on-surface)" },
    },
    "& nav button[data-on]": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "& .error": {
      margin: "0 10px 6px",
      padding: "8px 10px",
      borderRadius: "10px",
      fontSize: "13px",
      cursor: "pointer",
      color: "#e5484d",
      background: "color-mix(in srgb, #e5484d 12%, transparent)",
    },
    "& .scroll": { flex: 1, minHeight: 0, overflowY: "auto", padding: "0 10px 12px", display: "flex", flexDirection: "column", gap: "14px" },
    "& section": { display: "flex", flexDirection: "column", gap: "6px" },
    "& .label": { fontSize: "11px", fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "var(--md-sys-color-on-surface-variant)", padding: "0 2px" },
    "& .muted": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .row": { display: "flex", gap: "6px" },
    "& .row > button": { flex: 1 },
    "& .item": { display: "flex", alignItems: "center", gap: "10px", padding: "6px", borderRadius: "10px" },
    "& .item:hover": { background: "var(--md-sys-color-surface-container-high)" },
    "& .text": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", fontSize: "13.5px", lineHeight: 1.25 },
    "& .text strong": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& button.primary, & button.ghost, & button.danger": {
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "6px",
      height: "36px",
      padding: "0 14px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 800,
      transition: "filter 0.15s, transform 0.15s",
      _active: { transform: "scale(0.97)" },
      _disabled: { opacity: 0.55, cursor: "default" },
    },
    "& button.primary": { color: "var(--md-sys-color-on-primary)", background: "var(--md-sys-color-primary)", _hover: { filter: "brightness(1.08)" } },
    "& button.ghost": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "& button.danger": { color: "#e5484d", background: "color-mix(in srgb, #e5484d 12%, transparent)" },
    "& button.small": { height: "30px", padding: "0 10px", fontSize: "12.5px", flexShrink: 0 },
    "& button.link": { alignSelf: "flex-start", border: "none", padding: "2px", background: "none", cursor: "pointer", font: "inherit", fontSize: "12.5px", color: "#e5484d" },
    "& .moves": {
      display: "grid",
      gridTemplateColumns: "28px 1fr 1fr",
      gap: "2px 6px",
      maxHeight: "150px",
      overflowY: "auto",
      padding: "8px 10px",
      borderRadius: "10px",
      fontSize: "13px",
      fontVariantNumeric: "tabular-nums",
      background: "var(--md-sys-color-surface-container-high)",
      "& .n": { color: "var(--md-sys-color-on-surface-variant)" },
      "& .muted": { gridColumn: "1 / -1" },
    },
    "& .offer": {
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      padding: "10px",
      borderRadius: "12px",
      fontSize: "13.5px",
      fontWeight: 700,
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& .game": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "8px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "left",
      color: "inherit",
      background: "transparent",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& .game[data-on]": { background: "var(--md-sys-color-surface-container-highest)" },
    "& .game .text": { fontSize: "13px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "block" },
    "& .dotLive": { width: "8px", height: "8px", borderRadius: "50%", flexShrink: 0, background: "var(--md-sys-color-outline)" },
    "& .dotLive[data-live]": { background: "#10b981" },
    "& .seg": { display: "flex", gap: "2px", padding: "3px", borderRadius: "11px", background: "var(--md-sys-color-surface-container-high)" },
    "& .seg button": {
      flex: 1,
      height: "30px",
      border: "none",
      borderRadius: "8px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
    },
    "& .seg button[data-on]": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "& .me": { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px" },
    "& .me > div": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      padding: "10px 4px",
      borderRadius: "12px",
      background: "var(--md-sys-color-surface-container-high)",
      "& strong": { fontSize: "17px" },
      "& span": { fontSize: "11px", color: "var(--md-sys-color-on-surface-variant)" },
    },
    "& .pos": { width: "20px", textAlign: "center", fontWeight: 800, fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .rankRow[data-podium] .pos": { color: "var(--md-sys-color-primary)" },
    "& .rating": { fontWeight: 800, fontSize: "14px", fontVariantNumeric: "tabular-nums" },
    "& .tourHead": { display: "flex", alignItems: "center", gap: "10px", "& > .material-symbols-outlined": { color: "var(--md-sys-color-primary)" } },
    "& .champion": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "10px",
      borderRadius: "12px",
      fontWeight: 800,
      fontSize: "13.5px",
      color: "#10b981",
      background: "color-mix(in srgb, #10b981 12%, transparent)",
    },
    "& .chips": { display: "flex", flexWrap: "wrap", gap: "5px" },
    "& .chip": { padding: "4px 10px", borderRadius: "999px", fontSize: "12.5px", fontWeight: 700, background: "var(--md-sys-color-surface-container-highest)" },
    "& .bracket": { display: "flex", flexDirection: "column", gap: "10px" },
    "& .round": { display: "flex", flexDirection: "column", gap: "5px" },
    "& .match": {
      display: "flex",
      flexDirection: "column",
      padding: "6px 10px",
      borderRadius: "10px",
      fontSize: "13px",
      background: "var(--md-sys-color-surface-container-high)",
      "& [data-won]": { fontWeight: 800 },
      "& [data-won]::after": { content: '" ✓"', color: "#10b981" },
      "& [data-lost]": { color: "var(--md-sys-color-on-surface-variant)", textDecoration: "line-through" },
    },
    "& .watch": {
      alignSelf: "flex-start",
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      marginTop: "4px",
      padding: "2px 8px",
      border: "none",
      borderRadius: "999px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "11.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& .input": {
      height: "38px",
      padding: "0 12px",
      border: "none",
      outline: "none",
      borderRadius: "10px",
      font: "inherit",
      fontSize: "14px",
      color: "inherit",
      background: "var(--md-sys-color-surface-container-high)",
      _focus: { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    },
  },
});
