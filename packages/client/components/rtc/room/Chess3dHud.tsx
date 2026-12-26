import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Avatar } from "@revolt/ui";

import type { ChessTable3D, ChessView } from "./games/chess3d";
import { Card, Puff } from "./ui";

export function Chess3dHud(props: {
  view: ChessView;
  table: ChessTable3D;
  name: (id: string) => string;
  onLeave: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const s = () => props.view.state;
  const myTurn = () =>
    (props.view.me === 0 && s().turn === "w") || (props.view.me === 1 && s().turn === "b");

  const statusText = () => {
    if (s().over) {
      if (s().winner === "draw") return t`Draw!`;
      return props.view.me === s().winner ? t`Checkmate — You win!` : t`Checkmate!`;
    }
    if (!s().players[0] || !s().players[1]) return t`Waiting for an opponent…`;
    if (myTurn()) return s().check ? t`Your turn (Check!)` : t`Your turn — click a piece on the board`;
    return s().turn === "w" ? t`White's turn` : t`Black's turn`;
  };

  const Side = (p: { i: 0 | 1 }) => {
    const id = () => s().players[p.i];
    const user = () => (id() ? client().users.get(id()!) : undefined);
    const active = () => !s().over && ((p.i === 0 && s().turn === "w") || (p.i === 1 && s().turn === "b"));
    return (
      <div class="side" data-on={active() ? "" : undefined}>
        <Show when={id()} fallback={<span class="empty">{p.i === 0 ? "W" : "B"}</span>}>
          <Avatar size={28} src={user()?.avatarURL} fallback={props.name(id()!)} />
        </Show>
        <span>{id() ? props.name(id()!) : p.i === 0 ? t`White` : t`Black`}</span>
      </div>
    );
  };

  return (
    <Bar>
      <div class="players">
        <Side i={0} />
        <span class="vs">vs</span>
        <Side i={1} />
      </div>
      <span class="status">{statusText()}</span>
      <div class="tools">
        <Show when={s().over}>
          <Puff kind="main" type="button" onClick={() => props.table.reset()}>
            <Trans>New game</Trans>
          </Puff>
        </Show>
        <Puff kind="soft" type="button" onClick={props.onLeave}>
          <Trans>Leave table</Trans>
        </Puff>
      </div>
    </Bar>
  );
}

const Bar = styled(Card, {
  base: {
    position: "absolute",
    top: "14px",
    left: "50%",
    transform: "translateX(-50%)",
    zIndex: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: "14px",
    padding: "8px 14px",
    flexWrap: "wrap",
    maxWidth: "calc(100% - 24px)",
    "& .players": { display: "flex", alignItems: "center", gap: "8px" },
    "& .side": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "3px 8px 3px 4px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 800,
      background: "rgba(124, 92, 255, 0.1)",
      "&[data-on]": { background: "#7c5cff", color: "#fff" },
    },
    "& .empty": {
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      borderRadius: "50%",
      background: "#e4d5fa",
      color: "#3b2a5c",
      fontWeight: 900,
    },
    "& .vs": { fontSize: "12px", fontWeight: 800, opacity: 0.65 },
    "& .status": { fontSize: "13px", fontWeight: 800, color: "#5f4c82" },
    "& .tools": { display: "flex", gap: "6px" },
  },
});
