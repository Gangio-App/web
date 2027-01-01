import { pageHidden, resourceMode } from "@revolt/common/lib/resourceMode";
import { createResource, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { useState } from "@revolt/state";
import { useNavigate } from "@revolt/routing";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import "./ghost-stickers.css";

export const faces = ["wave", "love", "laugh", "sleep", "rage", "wow"];
const labels = ["👋", "💜", "😂", "😴", "😡", "🤩"];
const asset = (i: number, still = false) => "/stickers/snow-day/" + faces[i] + (still ? "-still.webp" : ".webp");
export { ghostMessage } from "@revolt/common/lib/gangio";
const checks = new Map<string, { until: number; valid: Promise<boolean> }>();

async function request(path: string, token?: string, data = {}) {
  const res = await fetch("/api/shop/public/" + path, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ...data }), signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw Error("Sticker request failed");
  return res.json();
}

// Verify the actual chat author or LiveKit identity, never an id from a payload.
export function checkGhost(token: string | undefined, author: string, receipt: string) {
  if (!token || !author || !/^[0-9a-f]{32}$/.test(receipt)) return Promise.resolve(false);
  const key = author + ":" + receipt;
  const cached = checks.get(key);
  if (cached && cached.until > Date.now()) return cached.valid;
  if (checks.size >= 128) checks.delete(checks.keys().next().value!);
  const valid = request("check_sticker", token, { author, receipt })
    .then(r => r.valid === true).catch(() => { checks.delete(key); return false; });
  checks.set(key, { until: Date.now() + 120000, valid });
  return valid;
}

export function GhostSheet(props: { large?: boolean }) {
  return <span class="snow-sheet" classList={{ "snow-large": !!props.large }}>
    <For each={faces}>{(_, i) =>
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset={asset(i(), true)} />
        <img loading="lazy" decoding="async" src={asset(i(), !props.large)} alt={labels[i()]} />
      </picture>}
    </For>
  </span>;
}

export function ChatGhost(props: { match: RegExpMatchArray; author: string }) {
  const state = useState();
  const [visible, show] = createSignal(false);
  let host!: HTMLSpanElement;
  onMount(() => {
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting));
    observer.observe(host);
    onCleanup(() => observer.disconnect());
  });
  const [valid] = createResource(() => [props.author, props.match[2], state.auth.getSession()?.token] as const,
    ([author, receipt, token]) => checkGhost(token, author, receipt));
  const index = () => Number(props.match[1]);
  return <span ref={host} style={{ display: "inline-block" }}>
    <Show when={valid()} fallback={"Snow Day " + labels[index()]}>
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset={asset(index(), true)} />
        <img width="136" height="136" src={asset(index(), !visible() || pageHidden() || resourceMode() === "eco")} alt={"Snow Day " + labels[index()]} />
      </picture>
    </Show>
  </span>;
}

export function StickerTab(props: { close: () => void; disabled: boolean; send: (index: number, receipt: string) => void }) {
  const { t } = useLingui();
  const state = useState();
  const navigate = useNavigate();
  const [license, { refetch }] = createResource(() => state.auth.getSession()?.token,
    token => request("stickers", token).then(r => r.receipt as string | null).catch(() => undefined));
  return <section class="snow-tab">
    <strong>Snow Day</strong>
    <div class="snow-sheet snow-large">
      <For each={faces}>{(_, i) =>
        <button type="button" disabled={props.disabled || license.loading || !license()} onClick={() => {
          const receipt = license();
          if (!receipt || props.disabled) return;
          props.send(i(), receipt);
          props.close();
        }}>
          <picture>
            <source media="(prefers-reduced-motion: reduce)" srcset={asset(i(), true)} />
            <img src={asset(i())} alt={labels[i()]} />
          </picture>
        </button>}
      </For>
    </div>
    <Show when={!license.loading && !license()}>
      <button type="button" class="snow-link" onClick={() => {
        if (license() !== null) { void refetch(); return; }
        props.close();
        navigate("/shop/stickers");
      }}>{license() === null ? t`Gang Shop` : t`Try again`} →</button>
    </Show>
  </section>;
}

export function GhostPicker(props: { send: (index: number, receipt: string) => void; disabled?: boolean; mascot?: boolean }) {
  const { t } = useLingui();
  const state = useState();
  const navigate = useNavigate();
  let panel!: HTMLDivElement;
  let trigger!: HTMLButtonElement;
  const [open, setOpen] = createSignal(false);
  const [license, { refetch }] = createResource(() => open() && state.auth.getSession()?.token,
    async token => request("stickers", token).then(r => r.receipt as string | null).catch(() => undefined));
  function position() {
    const r = trigger.getBoundingClientRect();
    panel.style.left = Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, r.right - panel.offsetWidth)) + "px";
    panel.style.top = Math.max(8, Math.min(innerHeight - panel.offsetHeight - 8,
      r.top > panel.offsetHeight + 10 ? r.top - panel.offsetHeight - 8 : r.bottom + 8)) + "px";
  }
  onMount(() => {
    panel.setAttribute("popover", "auto");
    const toggle = () => setOpen(panel.matches(":popover-open"));
    panel.addEventListener("toggle", toggle);
    const observer = new ResizeObserver(() => { if (panel.matches(":popover-open")) position(); });
    observer.observe(panel);
    onCleanup(() => { observer.disconnect(); panel.removeEventListener("toggle", toggle); });
  });
  return <>
    <button class="snow-trigger" type="button" ref={trigger} title={props.mascot ? undefined : t`Stickers`} data-view-tip={props.mascot ? "" : undefined} aria-label={t`Stickers`}
      disabled={props.disabled} aria-expanded={open()} onClick={e => {
        e.stopPropagation();
        panel.togglePopover();
        if (panel.matches(":popover-open")) position();
      }}>{props.mascot ? <img src={asset(0,true)} width="32" alt="" /> : <Symbol size={21}>note_stack</Symbol>}</button>
    <div ref={panel} class="snow-picker" onClick={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
      <strong>Snow Day</strong>
      <div class="snow-sheet">
        <Show when={open()}><For each={faces}>{(_, i) =>
          <button type="button" disabled={license.loading || !license()} onClick={() => {
            const receipt = license();
            if (!receipt || license.loading || props.disabled) return;
            panel.hidePopover();
            props.send(i(), receipt);
          }}><picture>
            <source media="(prefers-reduced-motion: reduce)" srcset={asset(i(), true)} />
            <img src={asset(i(), !open())} alt={labels[i()]} loading="lazy" />
          </picture></button>}
        </For></Show>
      </div>
      <Show when={!license.loading && !license()}>
        <button class="snow-link" type="button" onClick={() => {
          if (license() !== null) { void refetch(); return; }
          panel.hidePopover();
          if (document.fullscreenElement) void document.exitFullscreen();
          navigate("/shop/stickers");
        }}>{license() === null ? t`Gang Shop` : t`Try again`} →</button>
      </Show>
    </div>
  </>;
}
