import { SHADOW_ITEM_MARKER_PROPERTY_NAME, dndzone } from "solid-dnd-directive";
import {
  Accessor,
  For,
  JSX,
  Setter,
  createEffect,
  createSignal,
} from "solid-js";

interface Props<T> {
  type?: string;
  items: Item<T>[];
  disabled?: boolean;
  dragHandles?: boolean;
  children: (item: {
    item: T;
    dragDisabled: Accessor<boolean>;
    setDragDisabled: Setter<boolean>;
  }) => JSX.Element;
  onChange: (ids: string[]) => void;
  minimumDropAreaHeight?: string;
}

type Item<T> = { id: string } & T;

/**
 * The dnd zone library requires you to have an id key
 */
interface ContainerItem<T> {
  id: string;
  item: T;
}

interface DragHandleEvent<T> {
  detail: {
    items: ContainerItem<T>[];
  };
  type: "consider" | "finalize";
}

/**
 * Typescript removes dndzone because it thinks that it is not being used.
 * This trick prevents that from happening.
 * https://github.com/solidjs/solid/issues/1005#issuecomment-1134778606
 */
void dndzone;

/**
 * Draggable list container
 */
export function Draggable<T>(props: Props<T>) {
  const [dragDisabled, setDragDisabled] = createSignal(
    // eslint-disable-next-line solid/reactivity
    props.dragHandles || false,
  );

  const [containerItems, setContainerItems] = createSignal<ContainerItem<T>[]>(
    [],
  );

  createEffect(() => setDragDisabled(props.dragHandles || false));

  createEffect(() => {
    const items = props.items;
    // Solid keys For by reference. Keep surviving rows mounted on filter changes.
    setContainerItems(previous => {
      const byItem = new Map(previous.map(row => [row.item, row]));
      const next = items.map(item => byItem.get(item) ?? { id: item.id, item });
      return previous.length === next.length && next.every((row, i) => row === previous[i])
        ? previous : next;
    });
  });

  /**
   * Handle DND event from solid-dnd-directive
   * @param e
   */
  function handleDndEvent(e: DragHandleEvent<T>) {
    setDragDisabled(props.dragHandles || false);

    const { items: newContainerItems } = e.detail;
    setContainerItems(newContainerItems);

    if (e.type === "finalize") {
      props.onChange(
        newContainerItems.map((containerItems) => containerItems.id),
      );
    }
  }

  function isDisabled() {
    return props.disabled || dragDisabled();
  }

  return (
    <div
      use:dndzone={{
        type: props.type,
        items: containerItems,
        dragDisabled: isDisabled,
        flipDurationMs: props.type === "channels" || props.type === "category" ? 0 : 150,
        // the item under the cursor: lifted card with an accent ring
        transformDraggedElement: (el?: HTMLElement) => {
          if (!el) return;
          Object.assign(el.style, {
            borderRadius: "12px",
            background: "var(--md-sys-color-surface-container-high)",
            boxShadow:
              "0 0 0 2px var(--md-sys-color-primary), 0 12px 28px -6px rgba(0,0,0,0.55)",
            opacity: "0.97",
            cursor: "grabbing",
          });
        },
        // where it can go: a soft tint instead of an outlined box
        dropTargetStyle: {
          background:
            "color-mix(in srgb, var(--md-sys-color-primary) 7%, transparent)",
          borderRadius: "12px",
          minHeight: "12px",
          transition: "background 0.15s",
        },
      }}
      // @ts-expect-error missing jsx typing
      on:consider={handleDndEvent}
      on:finalize={handleDndEvent}
    >
      <For each={containerItems()}>
        {(containerItem) => (
          <div
            // the gap the dragged item leaves behind
            classList={{
              "dnd-shadow": !!(containerItem as unknown as Record<string, unknown>)[
                SHADOW_ITEM_MARKER_PROPERTY_NAME
              ],
            }}
            style={
              (containerItem as unknown as Record<string, unknown>)[
                SHADOW_ITEM_MARKER_PROPERTY_NAME
              ]
                ? {
                    opacity: 0.35,
                    outline: "2px dashed var(--md-sys-color-outline-variant)",
                    "outline-offset": "-2px",
                    "border-radius": "12px",
                  }
                : undefined
            }
          >
            {props.children({
              item: containerItem.item,
              dragDisabled,
              setDragDisabled,
            })}
          </div>
        )}
      </For>
    </div>
  );
}

export function createDragHandle(
  dragDisabled: Accessor<boolean>,
  setDragDisabled: Setter<boolean>,
) {
  function startDrag(e: Event) {
    e.preventDefault();
    setDragDisabled(false);
  }

  function endDrag() {
    setDragDisabled(true);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if ((e.key === "Enter" || e.key === " ") && dragDisabled())
      setDragDisabled(false);
  }

  return {
    tabindex: dragDisabled() ? 0 : -1,
    onmouseenter: startDrag,
    ontouchstart: startDrag,
    onmouseleave: endDrag,
    onkeydown: handleKeyDown,
    "aria-label": "drag-handle",
  };
}
