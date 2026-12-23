import { For, Show, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { floating as attachFloating } from "@revolt/ui/directives";

import { useClient } from "@revolt/client";
import { Avatar } from "@revolt/ui";

import { RoomIcon } from "./icons";
import { groupOf, isGroup } from "./pool/rules";
import { type PoolTable, type PoolView, ballColor } from "./pool/table";
import { Card, Puff } from "./ui";

/** Score, whose turn it is, and the controls of the 8-ball table */
export function PoolHud(props: { view: PoolView; table: PoolTable; name: (id: string) => string; onLeave: () => void }) {
  const { t } = useLingui();
  const s = () => props.view.state;
  const playing = () => props.view.me !== undefined;
  const two = () => !!(s().players[0] && s().players[1]);
  const [now, setNow] = createSignal(performance.now());
  const clock = setInterval(() => setNow(performance.now()), 500);
  onCleanup(() => clearInterval(clock));
  const seconds = () => Math.max(0, Math.ceil((props.view.until - now()) / 1000));
  const ticking = () => two() && (s().phase === "aim" || s().phase === "place") && !props.table.busy;

  const who = (i: 0 | 1) => {
    const id = s().players[i];
    return id ? props.name(id) : "";
  };

  function note() {
    const n = s().note;
    const me = props.view.me;
    if (s().phase === "over") {
      const w = s().winner ?? 0;
      return me === w ? t`You win!` : t`${who(w)} wins!`;
    }
    if (!n) return props.view.ready ? t`Your turn` : undefined;
    const own = me === n.who;
    const name = who(n.who);
    switch (n.k) {
      case "break":
        return two() ? (own ? t`You break` : t`${name} breaks`) : t`Practice until someone joins`;
      case "scratch":
        return own ? t`The white ball went in` : t`${name} potted the white ball`;
      case "nohit":
        return own ? t`You didn't hit a ball` : t`${name} didn't hit a ball`;
      case "wrong":
        return own ? t`Wrong ball first` : t`${name} hit the wrong ball first`;
      case "time":
        return own ? t`Your time ran out` : t`${name} ran out of time`;
      case "left":
        return t`The other player left. Practice until someone joins`;
      case "solid":
        return own ? t`You have the solid balls` : t`${name} has the solid balls`;
      case "stripe":
        return own ? t`You have the striped balls` : t`${name} has the striped balls`;
      case "again":
        return own ? t`Nice! Go again` : t`${name} goes again`;
      default:
        return undefined;
    }
  }
  function help() {
    if (!playing() || s().phase === "over" || props.table.busy) return undefined;
    if (props.view.placing) return t`Put the white ball where you like`;
    if (!props.view.ready) return undefined;
    return touch ? t`Drag to aim, then pull the slider` : t`Move to aim. Hold, pull back and let go to shoot`;
  }

  const Side = (p: { i: 0 | 1 }) => {
    const id = () => s().players[p.i];
    const client = useClient();
    const user = () => (id() ? client().users.get(id()!) : undefined);
    const group = () => groupOf(s(), p.i);
    const list = () => {
      const g = group();
      return g ? s().balls.map((b, n) => ({ n, down: !b })).filter((b) => isGroup(b.n, g)) : [];
    };
    const done = () => list().length > 0 && list().every((b) => b.down);
    return (
      <div class="side" data-side={p.i} data-turn={id() && s().turn === p.i && s().phase !== "over" ? "" : undefined} data-won={s().phase === "over" && s().winner === p.i ? "" : undefined}>
        <span class="face">
          <Show when={id()} fallback={<span class="empty">?</span>}>
            <Avatar size={34} src={user()?.avatarURL} fallback={props.name(id()!)} />
          </Show>
          <Show when={s().phase === "over" && s().winner === p.i}>
            <span class="crown">
              <RoomIcon name="crown" size={22} />
            </span>
          </Show>
        </span>
        <span class="who">
          <strong>{id() ? props.name(id()!) : t`Free place`}</strong>
          <span class="balls">
            <Show when={group()} fallback={<For each={[0, 1, 2, 3, 4, 5, 6]}>{() => <i class="none" />}</For>}>
              <For each={list()}>{(b) => <i data-down={b.down ? "" : undefined} data-stripe={b.n > 8 ? "" : undefined} style={{ "--c": ballColor(b.n) }} />}</For>
              <Show when={done()}>
                <i class="eight" style={{ "--c": ballColor(8) }} data-down={!s().balls[8] ? "" : undefined} />
              </Show>
            </Show>
          </span>
        </span>
      </div>
    );
  };

  // the slider: pull it down and let go
  const [pull, setPull] = createSignal(false);
  let track!: HTMLDivElement;
  const drag = (e: PointerEvent) => {
    const r = track.getBoundingClientRect();
    props.table.setPower((e.clientY - r.top - 18) / (r.height - 36));
  };
  let face!: HTMLButtonElement;
  const [spinning, setSpinning] = createSignal(false);
  const spin = (e: PointerEvent) => {
    const r = face.getBoundingClientRect();
    props.table.setSpin(((e.clientX - r.left) / r.width - 0.5) * 2.5, -((e.clientY - r.top) / r.height - 0.5) * 2.5);
  };

  return (
    <>
      <Top>
        <Card class="score">
          <Side i={0} />
          <span class="mid" data-low={ticking() && seconds() <= 10 ? "" : undefined}>
            <Show when={ticking()} fallback={<RoomIcon name="pool" size={26} />}>
              {seconds()}
            </Show>
          </span>
          <Side i={1} />
        </Card>
        <Show when={note() || help()}>
          <span class="note">
            <Show when={note()}>
              <strong>{note()}</strong>
            </Show>
            <Show when={help()}>
              <span>{help()}</span>
            </Show>
          </span>
        </Show>
      </Top>

      <Show when={playing()}>
        <Show when={props.view.ready}>
          <Power
            ref={track}
            role="slider"
            aria-label={t`Power`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(props.view.power * 100)}
            data-pull={pull() ? "" : undefined}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setPull(true);
              drag(e);
            }}
            onPointerMove={(e) => pull() && drag(e)}
            onPointerUp={() => {
              setPull(false);
              if (props.table.power > 0.05) props.table.shoot();
              else props.table.setPower(0);
            }}
            onPointerCancel={() => {
              setPull(false);
              props.table.setPower(0);
            }}
          >
            <span class="fill" style={{ height: `${props.view.power * 100}%` }} />
            <span class="knob" style={{ top: `calc(${props.view.power} * (100% - 36px))` }} />
          </Power>
          <Spin
            ref={(el: HTMLButtonElement) => {
              face = el;
              attachFloating(el, () => ({ tooltip: { placement: "right", content: t`Spin: where the cue hits the ball` } }));
            }}
            type="button"
            aria-label={t`Spin: where the cue hits the ball`}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setSpinning(true);
              spin(e);
            }}
            onPointerMove={(e) => spinning() && spin(e)}
            onPointerUp={() => setSpinning(false)}
            onDblClick={() => props.table.setSpin(0, 0)}
          >
            <i style={{ left: `${50 + props.view.spin.x * 36}%`, top: `${50 - props.view.spin.y * 36}%` }} />
          </Spin>
        </Show>
        <Actions>
          <Show when={s().phase === "over"}>
            <Puff kind="main" type="button" onClick={() => props.table.again()}>
              <Trans>Play again</Trans>
            </Puff>
          </Show>
          <Puff kind="cream" type="button" onClick={props.onLeave}>
            <RoomIcon name="leave" size={22} />
            <Trans>Leave the table</Trans>
          </Puff>
        </Actions>
      </Show>
    </>
  );
}

const touch = typeof matchMedia !== "undefined" && matchMedia("(hover: none)").matches;

const Top = styled("div", {
  base: {
    position: "absolute",
    top: "12px",
    left: "12px",
    right: "12px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    pointerEvents: "none",
    "& .score": { flexDirection: "row", alignItems: "center", gap: "6px", maxWidth: "100%", padding: "6px", borderRadius: "24px" },
    "& .side": {
      display: "flex",
      alignItems: "center",
      gap: "9px",
      width: "196px",
      minWidth: 0,
      padding: "5px 12px 5px 6px",
      borderRadius: "19px",
      transition: "background 0.2s",
    },
    "& .side[data-side='1']": { flexDirection: "row-reverse", padding: "5px 6px 5px 12px", textAlign: "right" },
    "& .side[data-side='1'] .who": { alignItems: "flex-end" },
    "& .side[data-turn]": { background: "#ecdffa" },
    "& .side[data-turn] .face": { animation: "gangioBob 1.4s ease-in-out infinite" },
    "& .side[data-won]": { background: "#ffe9a8" },
    "& .face": { position: "relative", display: "grid", flexShrink: 0 },
    "& .crown": { position: "absolute", top: "-15px", left: "50%", transform: "translateX(-50%) rotate(-8deg)" },
    "& .empty": { display: "grid", placeItems: "center", width: "34px", height: "34px", borderRadius: "50%", fontWeight: 900, color: "#a996c4", background: "#efe5f7" },
    "& .who": { display: "flex", flexDirection: "column", gap: "4px", minWidth: 0 },
    "& .who strong": { maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "13.5px", fontWeight: 900 },
    "& .balls": { display: "flex", gap: "3px" },
    "& .balls i": { width: "12px", height: "12px", borderRadius: "50%", background: "var(--c)", transition: "transform 0.3s cubic-bezier(.34,1.56,.64,1), opacity 0.3s" },
    "& .balls i[data-stripe]": { boxShadow: "inset 0 3px 0 #fff, inset 0 -3px 0 #fff, 0 0 0 1px rgba(59,42,92,0.16)" },
    "& .balls i[data-down]": { opacity: 0.18, transform: "scale(0.7)" },
    "& .balls i.none": { background: "#e8dcf2" },
    "& .mid": {
      display: "grid",
      placeItems: "center",
      flexShrink: 0,
      width: "44px",
      fontFamily: "var(--fonts-monospace, ui-monospace, monospace)",
      fontSize: "17px",
      fontWeight: 800,
    },
    "& .mid[data-low]": { color: "#e5484d", animation: "gangioBob 0.5s ease-in-out infinite" },
    "& .note": {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "center",
      columnGap: "8px",
      maxWidth: "100%",
      padding: "7px 15px",
      borderRadius: "16px",
      fontSize: "13px",
      fontWeight: 700,
      textAlign: "center",
      color: "#6b5a8a",
      background: "#fff8f1",
      boxShadow: "0 3px 0 #dccbea",
      "& strong": { fontWeight: 900, color: "#3b2a5c" },
    },
    "@media (max-width: 560px)": {
      "& .side": { width: "auto", flex: 1, gap: "6px" },
      "& .balls": { gap: "2px" },
      "& .balls i": { width: "9px", height: "9px" },
    },
  },
});

const Power = styled("div", {
  base: {
    position: "absolute",
    right: "18px",
    top: "50%",
    width: "46px",
    height: "min(250px, 44%)",
    transform: "translateY(-50%)",
    padding: "5px",
    borderRadius: "23px",
    cursor: "grab",
    touchAction: "none",
    background: "#fff8f1",
    boxShadow: "0 5px 0 #dccbea, 0 14px 26px -12px rgba(40,20,70,.5)",
    "&[data-pull]": { cursor: "grabbing" },
    "& .fill": { position: "absolute", left: "16px", right: "16px", top: "12px", maxHeight: "calc(100% - 24px)", minHeight: "14px", borderRadius: "7px", background: "#ff5fa8" },
    _before: { content: '""', position: "absolute", left: "16px", right: "16px", top: "12px", bottom: "12px", borderRadius: "7px", background: "#efe3f7" },
    "& .knob": {
      position: "absolute",
      left: "5px",
      width: "36px",
      height: "36px",
      borderRadius: "50%",
      background: "#7c5cff",
      boxShadow: "inset 0 -4px 0 #5f41dd, 0 0 0 3px #fff8f1",
    },
  },
});

const Spin = styled("button", {
  base: {
    position: "absolute",
    left: "18px",
    bottom: "calc(18px + var(--room-foot, 0px))",
    width: "74px",
    height: "74px",
    border: "none",
    borderRadius: "50%",
    cursor: "crosshair",
    touchAction: "none",
    background: "#fffdf8",
    boxShadow: "inset 0 -7px 0 #eee0f2, inset 0 0 0 3px #fff8f1, 0 5px 0 #dccbea, 0 14px 26px -12px rgba(40,20,70,.5)",
    "& i": { position: "absolute", width: "16px", height: "16px", margin: "-8px 0 0 -8px", borderRadius: "50%", background: "#ff5fa8", boxShadow: "inset 0 -3px 0 #df3f8a", pointerEvents: "none" },
    "&:focus-visible": { outline: "3px solid #7c5cff", outlineOffset: "3px" },
  },
});

/** In the corner, clear of the pockets */
const Actions = styled("div", {
  base: {
    position: "absolute",
    right: "18px",
    bottom: "calc(18px + var(--room-foot, 0px))",
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: "10px",
    maxWidth: "calc(100% - 128px)",
  },
});
