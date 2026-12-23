import { For, JSX, createEffect, createMemo, createSignal, on, onCleanup, untrack } from "solid-js";

/** What the grip of a row needs to start a drag */
export type SortHandle = JSX.HTMLAttributes<HTMLSpanElement>;

/** How far from the edge of the scrolling page the list starts to scroll along */
const EDGE = 60;

function scrollParent(el: HTMLElement): HTMLElement {
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) return node;
  }
  return document.documentElement;
}

/**
 * A vertical list you reorder by its grips. Rows stay where they are in the
 * page while you drag and only slide, so nothing is drawn again or jumps; the
 * new order is applied once, when you let go. The arrow keys work on the grip.
 */
export function SortableList<T extends { id: string }>(props: {
  items: T[];
  disabled?: boolean;
  /** Called with the new order. If it fails, the old order comes back. */
  onChange: (ids: string[]) => Promise<unknown>;
  children: (item: () => T, handle: SortHandle) => JSX.Element;
}) {
  const [moved, setMoved] = createSignal<string[]>();
  const [drag, setDrag] = createSignal<{ id: string; from: number; to: number; y: number; height: number }>();
  // off for the moment the rows swap places for real
  const [sliding, setSliding] = createSignal(false);
  const rows = new Map<string, HTMLDivElement>();

  const byId = createMemo(() => new Map(props.items.map((item) => [item.id, item])));
  const given = createMemo(() => props.items.map((item) => item.id).join());
  createEffect(on(given, () => setMoved(undefined), { defer: true }));

  const ids = createMemo(() => {
    const own = moved();
    if (own && own.length === byId().size && own.every((id) => byId().has(id))) return own;
    return props.items.map((item) => item.id);
  });

  function commit(order: string[]) {
    setMoved(order);
    props.onChange(order).catch(() => setMoved(undefined));
  }

  function moveTo(id: string, to: number) {
    const order = ids().filter((other) => other !== id);
    order.splice(to, 0, id);
    commit(order);
  }

  let stop: (() => void) | undefined;
  onCleanup(() => stop?.());

  function start(id: string, e: PointerEvent) {
    if (props.disabled || e.button !== 0 || drag()) return;
    const row = rows.get(id);
    if (!row) return;
    e.preventDefault();
    const grip = e.currentTarget as HTMLElement;
    grip.setPointerCapture(e.pointerId);

    const order = ids();
    const from = order.indexOf(id);
    const boxes = order.map((other) => {
      const el = rows.get(other)!;
      return { middle: el.offsetTop + el.offsetHeight / 2, top: el.offsetTop, height: el.offsetHeight };
    });
    const own = boxes[from];
    const last = boxes[boxes.length - 1];
    const scroller = scrollParent(row);
    const view =
      scroller === document.documentElement
        ? { top: 0, bottom: window.innerHeight }
        : scroller.getBoundingClientRect();
    const startY = e.clientY;
    const startScroll = scroller.scrollTop;
    let pointer = e.clientY;
    let frame = 0;

    setSliding(true);
    setDrag({ id, from, to: from, y: 0, height: own.height });

    const update = () => {
      const wanted = pointer - startY + scroller.scrollTop - startScroll;
      // stay inside the list
      const y = Math.max(boxes[0].top - own.top, Math.min(last.top + last.height - own.top - own.height, wanted));
      const top = own.top + y;
      let to = from;
      while (to > 0 && top < boxes[to - 1].middle) to--;
      while (to < boxes.length - 1 && top + own.height > boxes[to + 1].middle) to++;
      setDrag({ id, from, to, y, height: own.height });
    };

    const tick = () => {
      const up = view.top + EDGE - pointer;
      const down = pointer - (view.bottom - EDGE);
      const speed = up > 0 ? -Math.min(up, EDGE) / 5 : down > 0 ? Math.min(down, EDGE) / 5 : 0;
      if (speed) {
        const before = scroller.scrollTop;
        scroller.scrollTop += speed;
        if (scroller.scrollTop !== before) update();
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    const move = (ev: PointerEvent) => {
      pointer = ev.clientY;
      update();
    };
    const finish = (keep: boolean) => {
      stop?.();
      const now = drag();
      setSliding(false);
      setDrag(undefined);
      if (keep && now && now.to !== now.from) moveTo(id, now.to);
    };
    const drop = () => finish(true);
    const cancel = () => finish(false);
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      cancel();
    };

    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", drop);
    grip.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
    stop = () => {
      stop = undefined;
      cancelAnimationFrame(frame);
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", drop);
      grip.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
    };
  }

  /** Where a row is drawn while something is being dragged */
  function shift(id: string, index: number) {
    const now = drag();
    if (!now) return undefined;
    if (now.id === id) return `translateY(${now.y}px)`;
    if (index > now.from && index <= now.to) return `translateY(${-now.height}px)`;
    if (index < now.from && index >= now.to) return `translateY(${now.height}px)`;
    return undefined;
  }

  return (
    <div style={{ position: "relative" }}>
      <For each={ids()}>
        {(id, index) => {
          let latest = byId().get(id)!;
          const item = () => (latest = byId().get(id) ?? latest);
          const held = () => drag()?.id === id;
          onCleanup(() => rows.delete(id));
          const handle = {
            tabindex: 0,
            role: "button",
            get style() {
              return { "touch-action": "none", cursor: held() ? "grabbing" : undefined };
            },
            onPointerDown: (e: PointerEvent) => start(id, e),
            // letting go of the grip isn't a click on the row
            onClick: (e: MouseEvent) => e.stopPropagation(),
            onKeyDown: (e: KeyboardEvent) => {
              const to = index() + (e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0);
              if (props.disabled || to === index() || to < 0 || to >= ids().length) return;
              e.preventDefault();
              const grip = e.currentTarget as HTMLElement;
              moveTo(id, to);
              grip.focus();
            },
          } as SortHandle;
          // drawn once: a drag must never replace the grip being held
          const content = untrack(() => props.children(item, handle));
          return (
            <div
              ref={(el) => rows.set(id, el)}
              style={{
                position: "relative",
                transform: shift(id, index()),
                transition: sliding() && !held() ? "transform 0.16s cubic-bezier(.2, 0, 0, 1)" : "none",
                ...(held()
                  ? {
                      "z-index": 2,
                      "border-radius": "12px",
                      background: "var(--md-sys-color-surface-container-high)",
                      "box-shadow": "0 0 0 2px var(--md-sys-color-primary), 0 12px 28px -6px rgba(0, 0, 0, 0.55)",
                    }
                  : {}),
              }}
            >
              {content}
            </div>
          );
        }}
      </For>
    </div>
  );
}
