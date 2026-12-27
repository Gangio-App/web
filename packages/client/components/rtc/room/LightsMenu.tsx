import { For, Show, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { RoomIcon, type RoomIconName } from "./icons";
import { HUES, LAMPS, type LightId, isHue } from "./lights";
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
  const big = () => props.has.filter((x) => !LAMPS.includes(x));
  // the cinema: whole moods at once, and a colour for the lines on the walls
  const games = () => props.has.includes("pool") && props.has.includes("cove");
  const cinema = () => props.has.includes("stage");
  const hue = () => props.off.find(isHue) ?? "";
  const paint = (id: LightId | "") => props.onChange([...props.off.filter((x) => !isHue(x) && x !== "cove"), ...(id ? [id] : [])]);
  const MOODS: { id: "house" | "trailers" | "movie" | "party"; icon: RoomIconName; off: LightId[] }[] = [
    { id: "house", icon: "house", off: [] },
    { id: "trailers", icon: "trailer", off: ["room"] },
    { id: "movie", icon: "film", off: ["room", "cove", "sconces", "stage", "signs", "bar", "posters"] },
    { id: "party", icon: "disco", off: games()?["room","hue_party"]:["room", "sconces", "hue_party"] },
  ];
  const same = (a: LightId[], b: LightId[]) => a.length === b.length && a.every((x) => b.includes(x));
  // a chosen colour stays when the mood changes, except for the party's
  const kept = (input: LightId[]) => {
    const off=games()&&input.includes("stage")?props.has.filter(x=>!["pool","sconces","chess2","okey101"].includes(x)):input;
    return (off.includes("hue_party") ? off : [...off, ...props.off.filter((x) => isHue(x) && x !== "hue_party")]);
  };
  function mood(id: string) {
    if(games()&&id==="trailers")return t`Twilight`;
    if(games()&&id==="movie")return t`Table focus`;
    switch (id) {
      case "house":
        return t`House lights`;
      case "trailers":
        return t`Trailers`;
      case "movie":
        return t`Movie`;
      default:
        return t`Party`;
    }
  }
  const lamps = () => LAMPS.filter((x) => props.has.includes(x));

  function label(id: LightId): { name: string; icon: RoomIconName } {
    switch (id) {
      case "screen": return {name:t`Screen glow`,icon:"film"};
      case "night": return {name:t`Night light`,icon:"dark"};
      case "beam": return {name:t`Projector beam`,icon:"trailer"};
      case "dust": return {name:t`Sparkles`,icon:"stars"};
      case "sky": return {name:t`Sky glow`,icon:"stars"};
      case "aqua": return {name:t`Aqua neon`,icon:"neon"};
      case "melon": return {name:t`Pink neon`,icon:"neon"};
      case "okey101": return {name:t`101 Okey`,icon:"pool"};
      case "chess2": return {name:t`Chess II`,icon:"stage"};
      case "room":
        return cinema() ? { name: t`House lights`, icon: "house" } : { name: t`Room light`, icon: lit(id) ? "lights" : "dark" };
      case "cove":
        return { name: t`Colour lights`, icon: "neon" };
      case "stars":
        return { name: t`Starry ceiling`, icon: "stars" };
      case "sconces":
        return { name: games()?t`Chess tables`+" 1":t`Wall lamps`, icon: "sconce" };
      case "aisle":
        return { name: t`Step lights`, icon: "steps" };
      case "stage":
        return { name: t`Stage lights`, icon: "stage" };
      case "bar":
        return { name: t`Snack bar`, icon: "popcorn" };
      case "posters":
        return { name: t`Posters`, icon: "poster" };
      case "strings":
        return { name: t`String lights`, icon: "strings" };
      case "pool":
        return { name: games()?"Okey":t`Pool table lamps`, icon: "pool" };
      case "dance":
        return { name: t`Dance floor`, icon: "floor" };
      case "signs":
        return cinema() ? { name: t`Marquee`, icon: "sign" } : { name: t`Signs`, icon: "sign" };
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

  function hueName(id: string) {
    switch (id) {
      case "hue_pink":
        return t`Pink`;
      case "hue_blue":
        return t`Blue`;
      case "hue_mint":
        return t`Mint`;
      case "hue_gold":
        return t`Gold`;
      default:
        return t`Violet`;
    }
  }

  return (
    <Menu ref={card} role="group" aria-label={t`Lights`}>
      <h3>
        <Trans>Lights</Trans>
      </h3>
      <Show when={cinema()||games()}>
        <div class="moods">
          <For each={MOODS}>
            {(m) => (
              <button type="button" class="mood" aria-pressed={same(kept(m.off), props.off)} data-on={same(kept(m.off), props.off) ? "" : undefined} onClick={() => props.onChange(kept(m.off))}>
                <RoomIcon name={m.icon} size={30} />
                <span>{mood(m.id)}</span>
              </button>
            )}
          </For>
        </div>
      </Show>
      <Show when={props.has.includes("cove")}>
        <div class="hues" role="group" aria-label={t`Colour lights`}>
          <For each={HUES}>
            {(h) => (
              <button
                type="button"
                class="hue"
                aria-label={hueName(h.id)}
                aria-pressed={hue() === h.id}
                data-on={hue() === h.id ? "" : undefined}
                style={{ "--c": h.colour }}
                use:floating={{ tooltip: { placement: "top", content: hueName(h.id) } }}
                onClick={() => paint(h.id)}
              />
            )}
          </For>
        </div>
      </Show>
      <For each={big()}>
        {(id, i) => (
          <button type="button" class="row" role="switch" aria-checked={lit(id)} onClick={() => flip(id)}>
            <RoomIcon name={label(id).icon} size={26} />
            <span>{label(id).name}</span>
            <Show when={i() < 9}>
              <kbd class="key">{`Alt+${i() + 1}`}</kbd>
            </Show>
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
        <Show when={!cinema()&&!games()}>
          <Puff kind="soft" type="button" onClick={() => props.onChange([...props.has].filter((x) => !LAMPS.includes(x) && x !== "strings"))}>
            <Trans>Cosy</Trans>
          </Puff>
        </Show>
        <Puff kind="soft" type="button" onClick={() => props.onChange(kept([...props.has]))}>
          <Trans>All off</Trans>
        </Puff>
        <Puff kind="main" type="button" onClick={() => props.onChange(kept([]))}>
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
    "& .row .key": {
      padding: "2px 5px",
      borderRadius: "6px",
      fontSize: "10px",
      fontWeight: 700,
      fontFamily: "inherit",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-highest)",
      opacity: 0.75,
    },
    // the cinema's moods, two by two
    "& .moods": { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", padding: "0 6px" },
    "& .mood": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "3px",
      padding: "9px 6px 8px",
      border: "2.5px solid transparent",
      borderRadius: "18px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 900,
      color: "inherit",
      background: "#f3e8fb",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1)",
      _hover: { transform: "translateY(-2px)" },
      "&:focus-visible": { outline: "3px solid #7c5cff" },
      "&[data-on]": { borderColor: "#7c5cff", background: "#e6dcff" },
    },
    "& .hues": { display: "flex", justifyContent: "center", gap: "10px", padding: "13px 0 9px" },
    "& .hue": {
      width: "28px",
      height: "28px",
      border: "3px solid #fff",
      borderRadius: "50%",
      cursor: "pointer",
      background: "var(--c)",
      boxShadow: "0 0 0 2px #e2d3f3",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1)",
      _hover: { transform: "scale(1.12)" },
      "&[data-on]": { boxShadow: "0 0 0 3px #3b2a5c" },
      "&:focus-visible": { outline: "3px solid #7c5cff", outlineOffset: "3px" },
    },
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
