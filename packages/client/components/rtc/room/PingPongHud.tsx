import { createSignal, onCleanup, onMount } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Card, Puff } from "./ui";

/**
 * Real-time Table Tennis HUD driving the 3D ping-pong table inside the Game Room.
 */
export function PingPongHud(props: {
  onFrame: (active: boolean, bx: number, by: number, bz: number, pxN: number, pxS: number) => void;
  onClose: () => void;
}) {
  const [me, setMe] = createSignal(0);
  const [ai, setAi] = createSignal(0);

  let pxS = 0;
  let pxN = 0;
  let bx = 0;
  let bz = 0;
  let vx = 0.75;
  let vz = 1.85;
  let last = performance.now();
  let raf = 0;
  const keys = new Set<string>();

  onMount(() => {
    const down = (e: KeyboardEvent) => keys.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
    const move = (e: PointerEvent) => {
      const norm = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pxS = Math.max(-0.62, Math.min(0.62, norm * 0.75));
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointermove", move);

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (keys.has("a") || keys.has("arrowleft")) pxS = Math.max(-0.62, pxS - dt * 1.6);
      if (keys.has("d") || keys.has("arrowright")) pxS = Math.min(0.62, pxS + dt * 1.6);

      // Smooth AI opponent on the north side
      pxN += (Math.max(-0.62, Math.min(0.62, bx)) - pxN) * Math.min(1, dt * 4.5);

      bx += vx * dt;
      bz += vz * dt;

      if (bx > 0.68 || bx < -0.68) {
        bx = Math.max(-0.68, Math.min(0.68, bx));
        vx = -vx;
      }

      if (bz >= 1.12 && vz > 0) {
        if (Math.abs(bx - pxS) < 0.24) {
          vz = -Math.min(2.9, Math.abs(vz) * 1.04);
          vx = Math.max(-1.4, Math.min(1.4, (bx - pxS) * 3.4));
        } else {
          setAi((s) => s + 1);
          bx = 0;
          bz = 0;
          vz = -1.75;
          vx = (Math.random() - 0.5) * 1.2;
        }
      } else if (bz <= -1.12 && vz < 0) {
        if (Math.abs(bx - pxN) < 0.24) {
          vz = Math.min(2.9, Math.abs(vz) * 1.04);
          vx = Math.max(-1.4, Math.min(1.4, (bx - pxN) * 3.0));
        } else {
          setMe((s) => s + 1);
          bx = 0;
          bz = 0;
          vz = 1.75;
          vx = (Math.random() - 0.5) * 1.2;
        }
      }

      const arc = Math.abs(Math.cos((bz / 1.15) * (Math.PI / 2))) * 0.26;
      props.onFrame(true, bx, 0.81 + arc, bz, pxN, pxS);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);

    onCleanup(() => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointermove", move);
      props.onFrame(false, 0, 0.92, 0, 0, 0);
    });
  });

  return (
    <Bar>
      <span class="score">
        <strong>{me()}</strong> : <strong>{ai()}</strong>
      </span>
      <span class="hint">
        <Trans>Move your mouse or A / D to hit the ball</Trans>
      </span>
      <Puff kind="soft" type="button" onClick={props.onClose}>
        <Trans>Leave table</Trans>
      </Puff>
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
    "& .score": { fontSize: "18px", fontWeight: 900, color: "#7c5cff" },
    "& .hint": { fontSize: "12.5px", fontWeight: 700, color: "#6c598c" },
  },
});
