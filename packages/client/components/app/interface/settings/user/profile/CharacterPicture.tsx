import { For, Show, createEffect, createResource, createSignal, on, onCleanup } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { roomOutfits, saveRoomOutfit } from "@revolt/common/lib/gangio";
import { OutfitPanel } from "@revolt/rtc/room/OutfitPanel";
import { FACES, cleanOutfit, starterOutfit } from "@revolt/rtc/room/outfit";
import { BACKDROPS, type Backdrop, Portrait, backdropCss } from "@revolt/rtc/room/portrait";
import { Thumbs } from "@revolt/rtc/room/thumbs";
import type { Outfit } from "@revolt/rtc/room/types";
import { useState } from "@revolt/state";
import { Button, CircularProgress, Dialog } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/** Turned a little to the side, like someone looking up from their desk */
const YAW = 0.32;
const PITCH = 0.06;

/**
 * Your voice room character as a profile picture: its head on a Gangio
 * background. Drag to turn it; the picture goes to `onApply`.
 */
export function CharacterPicture(props: {
  /** What the character wears; without it, your saved outfit, which can then be changed here too */
  outfit?: Outfit;
  onClose: () => void;
  onApply: (file: File) => void | Promise<void>;
}) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const token = () => state.auth.getSession()?.token;

  const [backdrop, setBackdrop] = createSignal<Backdrop>("gangio");
  const [face, setFace] = createSignal<Outfit["face"]>();
  const [turn, setTurn] = createSignal({ yaw: YAW, pitch: PITCH });
  const [ready, setReady] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal("");
  const [dressing, setDressing] = createSignal(false);

  const [saved, { mutate }] = createResource(async () => {
    if (props.outfit) return props.outfit;
    const id = client().user!.id;
    const raw = await roomOutfits(token(), [id]).catch(() => ({}) as Record<string, unknown>);
    return raw[id] ? cleanOutfit(raw[id], starterOutfit(id)) : starterOutfit(id);
  });
  const look = () => {
    const o = saved();
    return o && { ...o, face: face() ?? o.face };
  };

  let portrait: Portrait | undefined;
  try {
    portrait = new Portrait();
  } catch {
    setFailed(true);
  }
  const thumbs = new Thumbs(96);
  onCleanup(() => {
    portrait?.dispose();
    thumbs.dispose();
  });

  createEffect(
    on(look, (o) => {
      if (!o || !portrait) return;
      void portrait.wear(o).then((ok) => {
        if (!ok) return setFailed(true);
        setReady(true);
        paint();
      });
    }),
  );
  const paint = () => portrait?.draw(backdrop(), turn().yaw, turn().pitch);
  createEffect(on([backdrop, turn], () => ready() && paint(), { defer: true }));

  let from: { x: number; y: number } | undefined;
  const move = (e: PointerEvent) => {
    if (!from) return;
    const { yaw, pitch } = turn();
    setTurn({
      yaw: Math.max(-1.1, Math.min(1.1, yaw + (e.clientX - from.x) * 0.009)),
      pitch: Math.max(-0.35, Math.min(0.5, pitch + (e.clientY - from.y) * 0.006)),
    });
    from = { x: e.clientX, y: e.clientY };
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, -0.06], ArrowDown: [0, 0.06] }[e.key];
    if (!step) return;
    e.preventDefault();
    const { yaw, pitch } = turn();
    setTurn({ yaw: Math.max(-1.1, Math.min(1.1, yaw + step[0])), pitch: Math.max(-0.35, Math.min(0.5, pitch + step[1])) });
  };

  async function apply() {
    if (!portrait || !ready() || busy()) return;
    setBusy(true);
    setError("");
    try {
      paint();
      await props.onApply(await portrait.file());
      props.onClose();
    } catch {
      setError(t`Couldn't change your profile picture. Try again.`);
    } finally {
      setBusy(false);
    }
  }

  function backdropName(b: Backdrop) {
    switch (b) {
      case "candy":
        return t`Candy`;
      case "berry":
        return t`Berry`;
      case "peach":
        return t`Peach`;
      case "lime":
        return t`Lime`;
      case "ocean":
        return t`Ocean`;
      case "night":
        return t`Night`;
      case "cream":
        return t`Cream`;
      default:
        return "Gangio";
    }
  }
  function faceName(f: Outfit["face"]) {
    switch (f) {
      case "chill":
        return t`Chill`;
      case "wink":
        return t`Wink`;
      case "cool":
        return t`Cool`;
      case "surprised":
        return t`Surprised`;
      case "sleepy":
        return t`Sleepy`;
      case "joy":
        return t`Joyful`;
      case "sweet":
        return t`Sweet`;
      case "fang":
        return t`Cheeky`;
      default:
        return t`Happy`;
    }
  }

  const FacePick = (p: { face: Outfit["face"] }) => {
    // the picture depends on the character, not on the expression picked now
    const [pic, setPic] = createSignal<string>();
    createEffect(
      on(saved, (o) => {
        if (!o) return;
        let live = true;
        onCleanup(() => (live = false));
        void thumbs.get({ ...o, face: p.face, eyewear: "none", beard: "none", hand: "none" }, "face", "close").then((u) => live && u && setPic(u));
      }),
    );
    return (
      <button
        type="button"
        class="face"
        aria-label={faceName(p.face)}
        data-on={look()?.face === p.face ? "" : undefined}
        use:floating={{ tooltip: { placement: "top", content: faceName(p.face) } }}
        onClick={() => setFace(p.face)}
      >
        <Show when={pic()}>{(src) => <img src={src()} alt="" draggable={false} />}</Show>
      </button>
    );
  };

  return (
    <>
      <Dialog show onClose={() => (dressing() ? setDressing(false) : props.onClose())} title={<Trans>Your character as a picture</Trans>} fitViewport minWidth={400}>
        <Content>
          <Show
            when={!failed()}
            fallback={
              <p class="note">
                <Symbol size={20}>view_in_ar_off</Symbol>
                <Trans>Your character couldn't load. Turn on hardware acceleration in your browser settings and try again.</Trans>
              </p>
            }
          >
            <div
              class="stage"
              tabIndex={0}
              role="img"
              aria-label={t`Your character. Use the arrow keys to turn it`}
              onKeyDown={key}
              onPointerDown={(e) => {
                from = { x: e.clientX, y: e.clientY };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={move}
              onPointerUp={() => (from = undefined)}
              onPointerCancel={() => (from = undefined)}
            >
              {portrait?.canvas}
              <div class="ring" />
              <Show when={!ready()}>
                <span class="wait">
                  <CircularProgress />
                </span>
              </Show>
            </div>
            <span class="hint">
              <Trans>Drag to turn</Trans>
            </span>

            <span class="label">
              <Trans>Background</Trans>
            </span>
            <div class="backs" role="group" aria-label={t`Background`}>
              <For each={Object.keys(BACKDROPS) as Backdrop[]}>
                {(b) => (
                  <button
                    type="button"
                    aria-label={backdropName(b)}
                    data-on={backdrop() === b ? "" : undefined}
                    style={{ background: backdropCss(b) }}
                    use:floating={{ tooltip: { placement: "top", content: backdropName(b) } }}
                    onClick={() => setBackdrop(b)}
                  />
                )}
              </For>
            </div>

            <span class="label">
              <Trans>Face</Trans>
            </span>
            <div class="faces" role="group" aria-label={t`Face`}>
              <For each={FACES}>{(f) => <FacePick face={f} />}</For>
            </div>
          </Show>

          <Show when={error()}>
            <p class="note" data-error="" role="alert">
              {error()}
            </p>
          </Show>
          <div class="actions">
            <Show when={!props.outfit && !failed()}>
              <Button variant="tonal" onPress={() => setDressing(true)} isDisabled={!saved()}>
                <Symbol size={18} style={{ "margin-inline-end": "7px" }}>checkroom</Symbol>
                <Trans>Change look</Trans>
              </Button>
            </Show>
            <span class="gap" />
            <Button variant="text" onPress={props.onClose}>
              <Trans>Cancel</Trans>
            </Button>
            <Button onPress={apply} isDisabled={!ready() || busy()}>
              <Trans>Use picture</Trans>
            </Button>
          </div>
        </Content>
      </Dialog>

      <Show when={dressing() && saved()}>
        <Portal mount={document.getElementById("floating")!}>
          <Wardrobe onClick={(e) => e.target === e.currentTarget && setDressing(false)}>
            <div>
              <OutfitPanel
                outfit={saved()!}
                onClose={() => setDressing(false)}
                onSave={async (o) => {
                  await saveRoomOutfit(token(), o);
                  setFace(undefined);
                  mutate(o);
                }}
              />
            </div>
          </Wardrobe>
        </Portal>
      </Show>
    </>
  );
}

const Wardrobe = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 100,
    display: "grid",
    placeItems: "center",
    background: "rgba(0,0,0,.6)",
    "& > div": { position: "relative", width: "min(376px, 100vw)", height: "min(760px, 100vh)" },
  },
});

const Content = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    color: "var(--md-sys-color-on-surface)",
    "& .stage": {
      position: "relative",
      alignSelf: "center",
      width: "min(272px, 100%, 40vh)",
      aspectRatio: "1",
      overflow: "hidden",
      borderRadius: "18px",
      cursor: "grab",
      touchAction: "none",
      userSelect: "none",
      background: "var(--md-sys-color-surface-container-highest)",
      _active: { cursor: "grabbing" },
      _focusVisible: { outline: "2px solid var(--md-sys-color-primary)", outlineOffset: "3px" },
    },
    "& .stage canvas": { display: "block", width: "100%", height: "100%" },
    // the corners that a round picture leaves out
    "& .ring": {
      position: "absolute",
      inset: 0,
      borderRadius: "50%",
      boxShadow: "0 0 0 999px rgba(0,0,0,.42)",
      pointerEvents: "none",
    },
    "& .wait": { position: "absolute", inset: 0, display: "grid", placeItems: "center" },
    "& .hint": { alignSelf: "center", marginTop: "8px", fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .label": { margin: "14px 0 8px", fontSize: "13px", fontWeight: 700 },
    "& .backs, & .faces": { display: "grid", gridTemplateColumns: "repeat(9, minmax(0, 1fr))", gap: "8px" },
    "& .backs": { gridTemplateColumns: "repeat(8, minmax(0, 1fr))" },
    "& .backs button, & .face": {
      width: "100%",
      height: "36px",
      padding: 0,
      border: "none",
      borderRadius: "11px",
      overflow: "hidden",
      cursor: "pointer",
      transition: "transform .15s",
      _hover: { transform: "scale(1.08)" },
      _focusVisible: { outline: "2px solid var(--md-sys-color-primary)", outlineOffset: "2px" },
    },
    "& .backs button[data-on], & .face[data-on]": {
      boxShadow: "0 0 0 2px var(--md-sys-color-surface-container-high), 0 0 0 4px var(--md-sys-color-primary)",
    },
    "& .face": { background: "var(--md-sys-color-surface-container-highest)" },
    "& .face img": { display: "block", width: "100%", height: "100%", objectFit: "cover" },
    "& .note": { display: "flex", alignItems: "center", gap: "10px", margin: "12px 0 0", fontSize: "13.5px", lineHeight: 1.45 },
    "& .note[data-error]": { color: "var(--md-sys-color-error)" },
    "& .actions": { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px", marginTop: "22px" },
    "& .gap": { flex: 1 },
    // on a phone: the look first, then the answer in one row
    "@media (max-width: 480px)": {
      "& .actions > button": { flex: 1 },
      "& .actions > button:first-child": { flex: "1 0 100%" },
      "& .gap": { display: "none" },
    },
  },
});
