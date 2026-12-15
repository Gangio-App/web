import { createSignal } from "solid-js";

import { type ChessGame, type ChessTournament, chessList, chessTournaments } from "@revolt/common/lib/gangio";

export type ChessLive = ReturnType<typeof chessLive>;

/**
 * Games and tournaments of one voice channel, kept current from the channel's
 * Gangio stream. Cheap enough to keep open for the whole call so challenges
 * show up even while the board is closed.
 */
export function chessLive(channel: string, token: () => string | undefined) {
  const [games, setGames] = createSignal<Record<string, ChessGame>>({});
  const [tournaments, setTournaments] = createSignal<Record<string, ChessTournament>>({});

  const upsert = (g: ChessGame) => setGames((m) => (newer(m[g.id], g) ? { ...m, [g.id]: g } : m));
  const upsertTournament = (t: ChessTournament) => setTournaments((m) => ({ ...m, [t.id]: t }));

  function load() {
    chessList(token(), channel)
      .then((list) => setGames(Object.fromEntries(list.map((g) => [g.id, g]))))
      .catch(() => {});
    chessTournaments(token(), channel)
      .then((list) => setTournaments(Object.fromEntries(list.map((t) => [t.id, t]))))
      .catch(() => {});
  }
  load();

  const source = new EventSource(`/api/social/public/stream/${channel}`);
  let opened = false;
  source.onopen = () => {
    // after a reconnect we may have missed moves
    if (opened) load();
    opened = true;
  };
  source.onmessage = (e) => {
    try {
      const ev = JSON.parse(e.data);
      if (ev.type === "chess") upsert(ev.game);
      else if (ev.type === "chess_tournament") upsertTournament(ev.tournament);
    } catch {
      // not ours
    }
  };

  return {
    games,
    tournaments,
    upsert,
    upsertTournament,
    reload: load,
    close: () => source.close(),
  };
}

/** Don't let a late answer put an older board back */
function newer(old: ChessGame | undefined, g: ChessGame) {
  if (!old) return true;
  if (old.status !== g.status) return true;
  return g.moves.length >= old.moves.length;
}
