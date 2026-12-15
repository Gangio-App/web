import { Show, createSignal } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { css } from "styled-system/css";

import { useClient } from "@revolt/client";

/** The badge bit that marks Genesis members, looked up once */
const [genesisBit, setGenesisBit] = createSignal<number>();
let asked = false;
function loadBit() {
  if (asked) return;
  asked = true;
  fetch("/api/badges/public")
    .then((r) => r.json())
    .then((d: { badges?: { name: string; bit: number }[] }) => {
      const b = d.badges?.find((x) => x.name === "Genesis Member");
      if (b) setGenesisBit(Number(b.bit));
    })
    .catch(() => (asked = false));
}

/** People we know just joined (your own purchase), before their badge reaches the client */
const [fresh, setFresh] = createSignal<string[]>([]);
export function markGenesis(userId: string) {
  setFresh((list) => (list.includes(userId) ? list : [...list, userId]));
}

/**
 * Genesis mark next to a member's name (in chat, the member list and DMs)
 */
export function GenesisIcon(props: { userId?: string; size?: number }) {
  const { t } = useLingui();
  const client = useClient();
  loadBit();

  const member = () => {
    if (props.userId && fresh().includes(props.userId)) return true;
    const bit = genesisBit();
    if (!bit || !props.userId) return false;
    const user = client().users.get(props.userId);
    return !!user && (user.badges & bit) !== 0;
  };

  return (
    <Show when={member()}>
      <img
        class={mark}
        src="/assets/badges/genesis.svg"
        alt=""
        draggable={false}
        use:floating={{ tooltip: { placement: "top", content: t`Genesis member` } }}
        style={{ width: `${props.size ?? 16}px`, height: `${props.size ?? 16}px` }}
      />
    </Show>
  );
}

const mark = css({
  flexShrink: 0,
  objectFit: "contain",
  verticalAlign: "middle",
  userSelect: "none",
});
