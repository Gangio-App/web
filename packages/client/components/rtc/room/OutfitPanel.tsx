import { For, Show, createSignal, onCleanup, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import {
  ACESFilmicToneMapping,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";
import { styled } from "styled-system/jsx";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { type RoomCharacter, makeCharacter } from "./chibi";
import {
  CLOTH_COLORS,
  EXTRAS,
  FACES,
  HAIRS,
  HAIR_COLORS,
  HATS,
  SHOES,
  SKINS,
  TOPS,
} from "./outfit";
import type { Outfit } from "./types";

type Tab = "body" | "hair" | "clothes" | "hat" | "face" | "extra";

/**
 * Dress your character: a turning preview and a choice per part. Nothing is
 * saved until you press Save.
 */
export function OutfitPanel(props: { outfit: Outfit; onClose: () => void; onSave: (o: Outfit) => Promise<void> }) {
  const { t } = useLingui();
  const [draft, setDraft] = createSignal<Outfit>({ ...props.outfit });
  const [tab, setTab] = createSignal<Tab>("body");
  const [busy, setBusy] = createSignal(false);
  let preview!: HTMLDivElement;
  let char: RoomCharacter | undefined;

  onMount(() => {
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    const scene = new Scene();
    const camera = new PerspectiveCamera(30, 1, 0.1, 50);
    camera.position.set(0, 1.05, 4.2);
    camera.lookAt(0, 0.72, 0);
    scene.add(new HemisphereLight("#d8ceff", "#3a2b55", 1.6));
    const key = new DirectionalLight("#ffffff", 1.6);
    key.position.set(2, 4, 3);
    scene.add(key);
    char = makeCharacter(draft());
    scene.add(char.root);
    preview.appendChild(renderer.domElement);
    const fit = () => {
      const w = preview.clientWidth;
      const h = preview.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(fit);
    ro.observe(preview);
    fit();

    let spin = 0.5;
    let dragX: number | undefined;
    preview.onpointerdown = (e) => {
      dragX = e.clientX;
      preview.setPointerCapture(e.pointerId);
    };
    preview.onpointermove = (e) => {
      if (dragX === undefined) return;
      spin += (e.clientX - dragX) * 0.012;
      dragX = e.clientX;
    };
    preview.onpointerup = () => (dragX = undefined);

    let last = performance.now();
    let frame = 0;
    const loop = () => {
      frame = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (dragX === undefined) spin += dt * 0.5;
      char!.root.rotation.y = spin;
      char!.update(dt, "idle", 0);
      renderer.render(scene, camera);
    };
    loop();
    onCleanup(() => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      char?.dispose();
      renderer.dispose();
    });
  });

  const set = <K extends keyof Outfit>(k: K, v: Outfit[K]) => {
    const next = { ...draft(), [k]: v };
    setDraft(next);
    char?.setOutfit(next);
  };

  async function save() {
    setBusy(true);
    try {
      await props.onSave(draft());
      props.onClose();
    } finally {
      setBusy(false);
    }
  }

  function tabLabel(x: Tab) {
    switch (x) {
      case "body":
        return t`Body`;
      case "hair":
        return t`Hair`;
      case "clothes":
        return t`Clothes`;
      case "hat":
        return t`Hats`;
      case "face":
        return t`Face`;
      default:
        return t`Extras`;
    }
  }

  function optionLabel(v: string) {
    switch (v) {
      case "none":
        return t`None`;
      case "short":
        return t`Short`;
      case "spiky":
        return t`Spiky`;
      case "bob":
        return t`Bob`;
      case "long":
        return t`Long`;
      case "bun":
        return t`Bun`;
      case "mohawk":
        return t`Mohawk`;
      case "curly":
        return t`Curly`;
      case "tee":
        return t`T-shirt`;
      case "hoodie":
        return t`Hoodie`;
      case "jacket":
        return t`Jacket`;
      case "tank":
        return t`Tank top`;
      case "sweater":
        return t`Sweater`;
      case "suit":
        return t`Suit`;
      case "sneakers":
        return t`Sneakers`;
      case "boots":
        return t`Boots`;
      case "slides":
        return t`Slides`;
      case "cap":
        return t`Cap`;
      case "beanie":
        return t`Beanie`;
      case "crown":
        return t`Crown`;
      case "headphones":
        return t`Headphones`;
      case "cat_ears":
        return t`Cat ears`;
      case "halo":
        return t`Halo`;
      case "party":
        return t`Party hat`;
      case "happy":
        return t`Happy`;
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
      case "glasses":
        return t`Glasses`;
      case "sunglasses":
        return t`Sunglasses`;
      case "scarf":
        return t`Scarf`;
      case "backpack":
        return t`Backpack`;
      case "wings":
        return t`Wings`;
      case "cape":
        return t`Cape`;
      default:
        return v;
    }
  }

  const Chips = (p: { list: readonly string[]; k: keyof Outfit }) => (
    <div class="chips">
      <For each={p.list}>
        {(v) => (
          <button type="button" data-on={draft()[p.k] === v ? "" : undefined} onClick={() => set(p.k, v)}>
            {optionLabel(v)}
          </button>
        )}
      </For>
    </div>
  );

  const Swatches = (p: { list: readonly string[]; k: keyof Outfit }) => (
    <div class="swatches">
      <For each={p.list}>
        {(c) => (
          <button
            type="button"
            aria-label={c}
            data-on={draft()[p.k] === c ? "" : undefined}
            style={{ background: c }}
            onClick={() => set(p.k, c)}
          />
        )}
      </For>
    </div>
  );

  return (
    <Panel>
      <header>
        <strong>
          <Trans>Your character</Trans>
        </strong>
        <button type="button" class="x" aria-label={t`Close`} onClick={props.onClose}>
          <Symbol size={20}>close</Symbol>
        </button>
      </header>
      <div class="preview" ref={preview} />
      <nav>
        <For each={["body", "hair", "clothes", "hat", "face", "extra"] as Tab[]}>
          {(x) => (
            <button type="button" data-on={tab() === x ? "" : undefined} onClick={() => setTab(x)}>
              {tabLabel(x)}
            </button>
          )}
        </For>
      </nav>
      <div class="body">
        <Show when={tab() === "body"}>
          <span class="label">
            <Trans>Skin</Trans>
          </span>
          <Swatches list={SKINS} k="skin" />
        </Show>
        <Show when={tab() === "hair"}>
          <span class="label">
            <Trans>Style</Trans>
          </span>
          <Chips list={HAIRS} k="hair" />
          <span class="label">
            <Trans>Colour</Trans>
          </span>
          <Swatches list={HAIR_COLORS} k="hairColor" />
        </Show>
        <Show when={tab() === "clothes"}>
          <span class="label">
            <Trans>Top</Trans>
          </span>
          <Chips list={TOPS} k="top" />
          <Swatches list={CLOTH_COLORS} k="topColor" />
          <span class="label">
            <Trans>Trousers</Trans>
          </span>
          <Swatches list={CLOTH_COLORS} k="bottomColor" />
          <span class="label">
            <Trans>Shoes</Trans>
          </span>
          <Chips list={SHOES} k="shoes" />
        </Show>
        <Show when={tab() === "hat"}>
          <Chips list={HATS} k="hat" />
        </Show>
        <Show when={tab() === "face"}>
          <Chips list={FACES} k="face" />
        </Show>
        <Show when={tab() === "extra"}>
          <Chips list={EXTRAS} k="extra" />
        </Show>
      </div>
      <footer>
        <button type="button" class="ghost" onClick={props.onClose}>
          <Trans>Cancel</Trans>
        </button>
        <button type="button" class="save" disabled={busy()} onClick={save}>
          <Trans>Save</Trans>
        </button>
      </footer>
    </Panel>
  );
}

const Panel = styled("div", {
  base: {
    position: "absolute",
    top: "12px",
    right: "12px",
    bottom: "64px",
    width: "min(320px, calc(100% - 24px))",
    display: "flex",
    flexDirection: "column",
    borderRadius: "18px",
    overflow: "hidden",
    color: "#fff",
    background: "rgba(16, 14, 26, 0.92)",
    backdropFilter: "blur(14px)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.07), 0 20px 40px -20px rgba(0,0,0,0.6)",
    animation: "gangioPopIn 0.25s cubic-bezier(.34,1.56,.64,1)",
    zIndex: 2,
    "& header": { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 12px 0 16px", fontSize: "15px" },
    "& .x": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      color: "rgba(255,255,255,0.7)",
      background: "transparent",
      _hover: { background: "rgba(255,255,255,0.1)", color: "#fff" },
    },
    "& .preview": { flexShrink: 0, height: "190px", cursor: "grab" },
    "& nav": { display: "flex", gap: "2px", padding: "0 10px", flexWrap: "wrap" },
    "& nav button": {
      padding: "7px 10px",
      border: "none",
      borderRadius: "9px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "rgba(255,255,255,0.65)",
      background: "transparent",
      _hover: { color: "#fff", background: "rgba(255,255,255,0.08)" },
    },
    "& nav button[data-on]": { color: "#fff", background: "rgba(255,255,255,0.14)" },
    "& .body": { flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: "10px", padding: "12px 14px" },
    "& .label": { fontSize: "11px", fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "rgba(255,255,255,0.5)" },
    "& .chips": { display: "flex", flexWrap: "wrap", gap: "6px" },
    "& .chips button": {
      padding: "7px 11px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "#fff",
      background: "rgba(255,255,255,0.08)",
      transition: "background 0.15s, transform 0.15s cubic-bezier(.34,1.56,.64,1)",
      _hover: { background: "rgba(255,255,255,0.14)", transform: "translateY(-1px)" },
    },
    "& .chips button[data-on]": { background: "var(--md-sys-color-primary)" },
    "& .swatches": { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(28px, 1fr))", gap: "7px" },
    "& .swatches button": {
      aspectRatio: "1",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.15)",
      transition: "transform 0.15s cubic-bezier(.34,1.56,.64,1), box-shadow 0.15s",
      _hover: { transform: "scale(1.1)" },
    },
    "& .swatches button[data-on]": { boxShadow: "0 0 0 2px rgba(16,14,26,1), 0 0 0 4px #fff" },
    "& footer": { display: "flex", justifyContent: "flex-end", gap: "8px", padding: "10px 14px 14px" },
    "& footer button": {
      height: "36px",
      padding: "0 16px",
      border: "none",
      borderRadius: "11px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 800,
    },
    "& .ghost": { color: "rgba(255,255,255,0.8)", background: "rgba(255,255,255,0.08)" },
    "& .save": { color: "#fff", background: "var(--md-sys-color-primary)" },
    "& .save:disabled": { opacity: 0.6, cursor: "default" },
  },
});
