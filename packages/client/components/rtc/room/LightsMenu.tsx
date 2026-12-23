import { For, Show, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { RoomIcon, type RoomIconName } from "./icons";
import { LAMPS, type LightId } from "./lights";
import { Card, Knob, Puff } from "./ui";

const LAVA: Partial<Record<LightId, string>> = { berry: "#ff5fa8", lime: "#5fd98a", ocean: "#3fa7f5", peach: "#ff9440", mini: "#8a5cff" };

/** Every light in the room with its own switch. Everyone in the call sees the change */
export function LightsMenu(props: { has: LightId[]; off: LightId[]; onChange: (off: LightId[]) => void; onClose: () => void }) {
  const { t } = useLingui();
  let card!: HTMLDivElement;
  const outside = (e: PointerEvent) => {
    const at = e.target as HTMLElement;
    if (!card.contains(at) && !at.closest?.("[data-lights-button]")) props.onClose();
  };
  document.addEventListener("pointerdown", outside);
  onCleanup(() => document.removeEventListener("pointerdown", outside));

  const lit = (id: LightId) => !props.off.includes(id);
  const flip = (id: LightId) => props.onChange(lit(id) ? [...props.off, id] : props.off.filter((x) => x !== id));
  const big = () => (["room", "strings", "pool", "dance", "signs"] as LightId[]).filter((x) => props.has.includes(x));
  const lamps = () => LAMPS.filter((x) => props.has.includes(x));

  function label(id: LightId): { name: string; icon: RoomIconName } {
    switch (id) {
      case "room":
        return { name: t`Room light`, icon: lit(id) ? "lights" : "dark" };
      case "strings":
        return { name: t`String lights`, icon: "strings" };
      case "pool":
        return { name: t`Pool table lamps`, icon: "pool" };
      case "dance":
        return { name: t`Dance floor`, icon: "floor" };
      case "signs":
        return { name: t`Signs`, icon: "sign" };
      case "berry":
        return { name: t`Berry lava lamp`, icon: "lava" };
      case "lime":
        return { name: t`Lime lava lamp`, icon: "lava" };
      case "ocean":
        return { name: t`Ocean lava lamp`, icon: "lava" };
      case "peach":
        return { name: t`Peach lava lamp`, icon: "lava" };
      default:
        return { name: t`Mini lava lamp`, icon: "lava" };
    }
  }

  return (
    <Menu ref={card} role="group" aria-label={t`Lights`}>
      <h3>
        <Trans>Lights</Trans>
      </h3>
      <For each={big()}>
        {(id) => (
          <button type="button" class="row" role="switch" aria-checked={lit(id)} onClick={() => flip(id)}>
            <RoomIcon name={label(id).icon} size={26} />
            <span>{label(id).name}</span>
            <Knob data-on={lit(id) ? "" : undefined} />
          </button>
        )}
      </For>
      <Show when={lamps().length}>
        <span class="sub">
          <Trans>Lava lamps</Trans>
        </span>
        <div class="lamps">
          <For each={lamps()}>
            {(id) => (
              <button
                type="button"
                class="lamp"
                role="switch"
                aria-checked={lit(id)}
                aria-label={label(id).name}
                data-on={lit(id) ? "" : undefined}
                style={{ "--c": LAVA[id] }}
                use:floating={{ tooltip: { placement: "top", content: label(id).name } }}
                onClick={() => flip(id)}
              >
                <i />
              </button>
            )}
          </For>
        </div>
      </Show>
      <div class="all">
        <Puff kind="soft" type="button" onClick={() => props.onChange([...props.has].filter((x) => !LAMPS.includes(x) && x !== "strings"))}>
          <Trans>Cosy</Trans>
        </Puff>
        <Puff kind="soft" type="button" onClick={() => props.onChange([...props.has])}>
          <Trans>All off</Trans>
        </Puff>
        <Puff kind="main" type="button" onClick={() => props.onChange([])}>
          <Trans>All on</Trans>
        </Puff>
      </div>
    </Menu>
  );
}

const Menu = styled(Card, {
  base: {
    position: "absolute",
    left: "50%",
    bottom: "calc(100% + 14px)",
    marginLeft: "-146px",
    width: "292px",
    // the call stage is a size container: never taller than what is left of it
    maxHeight: "min(540px, calc(100cqh - 96px - var(--room-foot, 0px)))",
    overflowY: "auto",
    scrollbarWidth: "thin",
    scrollbarColor: "#d9c8f2 transparent",
    gap: "2px",
    padding: "16px 12px 18px",
    transformOrigin: "50% 100%",
    "& h3": { padding: "0 8px 8px" },
    "& .row": {
      display: "flex",
      alignItems: "center",
      gap: "11px",
      padding: "8px",
      border: "none",
      borderRadius: "15px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      textAlign: "left",
      color: "inherit",
      background: "transparent",
      _hover: { background: "#f3e8fb" },
      "&:focus-visible": { outline: "3px solid #7c5cff" },
      "& > span:nth-of-type(1)": { flex: 1 },
    },
    "& .sub": { padding: "8px 8px 6px", fontSize: "13px", fontWeight: 900 },
    "& .lamps": { display: "flex", justifyContent: "space-between", padding: "0 6px" },
    // little lava lamps: glass, blob, base
    "& .lamp": {
      position: "relative",
      width: "44px",
      height: "62px",
      border: "none",
      borderRadius: "15px",
      cursor: "pointer",
      background: "transparent",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1)",
      _hover: { background: "#f3e8fb", transform: "translateY(-2px)" },
      "&:focus-visible": { outline: "3px solid #7c5cff" },
      _before: {
        content: '""',
        position: "absolute",
        left: "12px",
        top: "7px",
        width: "20px",
        height: "37px",
        background: "#d5c8e2",
        clipPath: "polygon(28% 0, 72% 0, 100% 100%, 0 100%)",
        transition: "background 0.25s",
      },
      _after: {
        content: '""',
        position: "absolute",
        left: "11px",
        top: "44px",
        width: "22px",
        height: "12px",
        background: "#7c5cff",
        clipPath: "polygon(0 0, 100% 0, 78% 45%, 100% 100%, 0 100%, 22% 45%)",
      },
      "& i": { position: "absolute", zIndex: 1, left: "17px", top: "31px", width: "10px", height: "10px", borderRadius: "50%", background: "#a695bd", transition: "background 0.25s" },
    },
    "& .lamp[data-on]": {
      _before: { background: "color-mix(in srgb, var(--c) 34%, #fff)" },
      "& i": { background: "var(--c)", animation: "gangioLava 2.8s ease-in-out infinite" },
    },
    "& .all": { display: "flex", gap: "8px", padding: "14px 6px 0", "& button": { flex: 1, padding: 0, fontSize: "13px" } },
  },
});
