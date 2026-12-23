import Folder from "@material-design-icons/svg/outlined/folder.svg?component-solid";
import Read from "@material-design-icons/svg/outlined/mark_chat_read.svg?component-solid";
import Bell from "@material-design-icons/svg/outlined/notifications.svg?component-solid";
import Mute from "@material-design-icons/svg/outlined/notifications_off.svg?component-solid";
import Shield from "@material-design-icons/svg/outlined/verified_user.svg?component-solid";
import Eye from "@material-design-icons/svg/outlined/visibility_off.svg?component-solid";
import { useClient } from "@revolt/client";
import { countLabel, serverCount } from "@revolt/client/unread";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import {
  type JSX,
  For,
  Show,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";
import { Portal } from "solid-js/web";
import type { Server } from "stoat.js";
import {
  ContextMenu,
  ContextMenuDivider,
  ContextMenuButton as Item,
  ContextMenuSubMenu as Sub,
} from "../../../../components/app/menus/ContextMenu";
import {
  type DropZone,
  type RailFolder,
  railIcons,
} from "../../../../components/state/stores/rail";
import "./folderRail.css";

export function DownloadMenu() {
  const o = useState().ordering;
  return (
    <ContextMenu>
      <Item icon={Eye} onClick={() => o.hideDownload(!o.hiddenDownload())}>
        {o.hiddenDownload() ? "Show download button" : "Hide download button"}
      </Item>
    </ContextMenu>
  );
}

function FolderEditor(props: { folder: RailFolder; close: () => void }) {
  const o = useState().ordering;
  const [name, setName] = createSignal(props.folder.name);
  const [color, setColor] = createSignal(props.folder.color);
  const [icon, setIcon] = createSignal(props.folder.icon);
  const [solo, setSolo] = createSignal(props.folder.showIcon);
  let dialog!: HTMLDialogElement;
  onMount(() => dialog.showModal());
  function save(remove = false) {
    const id = props.folder.id;
    o.saveFolders(
      remove
        ? o.folders().filter((f) => f.id !== id)
        : o
            .folders()
            .map((f) =>
              f.id === id
                ? {
                    ...f,
                    name: name().trim(),
                    color: color(),
                    icon: icon(),
                    showIcon: solo(),
                  }
                : f,
            ),
    );
    dialog.close();
  }
  return (
    <Portal>
      <dialog
        class="rail-editor"
        ref={dialog}
        onClose={props.close}
        aria-label="Folder settings"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <header>
            <strong>Folder settings</strong>
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.close()}
            >
              ×
            </button>
          </header>
          <label>
            Folder name
            <input
              maxlength={64}
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
              placeholder="Use server names"
            />
          </label>
          <label>
            Folder color
            <div class="rail-color">
              <input
                required
                pattern="#[a-fA-F0-9]{6}"
                value={color()}
                onInput={(e) => setColor(e.currentTarget.value)}
              />
              <input
                aria-label="Choose a color"
                type="color"
                value={/^#[0-9a-f]{6}$/i.test(color()) ? color() : "#8264fa"}
                onInput={(e) => setColor(e.currentTarget.value)}
              />
            </div>
          </label>
          <label class="rail-toggle">
            Show icon when collapsed
            <input
              type="checkbox"
              checked={solo()}
              onChange={(e) => setSolo(e.currentTarget.checked)}
            />
          </label>
          <label>
            Folder icon
            <div class="rail-icons">
              <For each={railIcons}>
                {(i) => (
                  <button
                    type="button"
                    aria-label={i}
                    aria-pressed={i === icon()}
                    onClick={() => setIcon(i)}
                  >
                    <Symbol size={20}>{i}</Symbol>
                  </button>
                )}
              </For>
            </div>
          </label>
          <small>Deleting the folder keeps all servers in your list.</small>
          <footer>
            <button class="remove" type="button" onClick={() => save(true)}>
              Delete folder
            </button>
            <button type="button" onClick={() => dialog.close()}>
              Cancel
            </button>
            <button class="save">Save</button>
          </footer>
        </form>
      </dialog>
    </Portal>
  );
}

export function FolderRail(props: {
  servers: Server[];
  selected?: string;
  children: (e: { item: Server }) => JSX.Element;
}) {
  const state = useState(),
    client = useClient(),
    o = state.ordering,
    n = state.notifications;
  const { showError } = useModals();
  const [editing, edit] = createSignal<string>();
  const editEvent = (e: Event) => edit((e as CustomEvent<string>).detail);
  window.addEventListener("edit-rail-folder", editEvent);
  onCleanup(() => window.removeEventListener("edit-rail-folder", editEvent));
  const folder = (id: string) => o.folders().find((f) => f.id === id);
  const ids = createMemo(() => {
    const parents = new Map(
      o.folders().flatMap((f) => f.ids.map((id) => [id, f.id] as const)),
    );
    return [...new Set(props.servers.map((s) => parents.get(s.id) ?? s.id))];
  });
  const [hover, setHover] = createSignal<{ id: string; zone: DropZone }>();
  const [moving, setMoving] = createSignal("");
  const previewFolder = () => folder(moving());
  const previewServers = createMemo(() => {
    const group = previewFolder();
    return props.servers.filter(s => group ? group.ids.includes(s.id) : s.id === moving());
  });
  let preview!: HTMLDivElement;
  let cancelDrag: (() => void) | undefined;
  onCleanup(() => cancelDrag?.());

  function startDrag(e: PointerEvent, source: string) {
    if (e.button !== 0 || !e.isPrimary || e.pointerType === "touch") return;
    cancelDrag?.();
    const tile = e.currentTarget as HTMLElement;
    const pointer = e.pointerId;
    let active = false;
    let width = 0;
    // Keep native link and image previews out of this pointer gesture.
    function preventNative(event: DragEvent) {
      if (tile.contains(event.target as Node)) event.preventDefault();
    }
    window.addEventListener("dragstart", preventNative, true);
    function targetAt(event: PointerEvent) {
      const row = document.elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-rail-id]");
      const id = row?.dataset.railId;
      if (!row || !id || id === source) return;
      const rect = row.getBoundingClientRect();
      const y = (event.clientY - rect.top) / rect.height;
      const zone: DropZone = folder(source) ? (y < .5 ? "before" : "after")
        : y < .2 ? "before" : y > .8 ? "after" : "inside";
      return { id, zone };
    }
    function move(event: PointerEvent) {
      if (event.pointerId !== pointer) return;
      if (!active) {
        if (Math.hypot(event.clientX - e.clientX, event.clientY - e.clientY) < 5) return;
        active = true;
        tile.setPointerCapture(pointer);
        setMoving(source);
        width = preview.offsetWidth;
      }
      event.preventDefault();
      const x = event.clientX + width + 20 < window.innerWidth
        ? event.clientX + 16 : Math.max(4, event.clientX - width - 16);
      const y = Math.max(4, Math.min(event.clientY - 24, window.innerHeight - 52));
      preview.style.transform = "translate3d(" + x + "px," + y + "px,0)";
      setHover(targetAt(event));
      let list = tile.parentElement;
      while (list && list.scrollHeight <= list.clientHeight) list = list.parentElement;
      if (list) {
        const bounds = list.getBoundingClientRect();
        if (event.clientY < bounds.top + 24) list.scrollTop -= 12;
        else if (event.clientY > bounds.bottom - 24) list.scrollTop += 12;
      }
    }
    function cancel() {
      window.removeEventListener("dragstart", preventNative, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", end, true);
      window.removeEventListener("pointercancel", cancel, true);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", key);
      if (tile.hasPointerCapture(pointer)) tile.releasePointerCapture(pointer);
      setMoving("");
      setHover();
      cancelDrag = undefined;
    }
    function key(event: KeyboardEvent) { if (event.key === "Escape") cancel(); }
    function end(event: PointerEvent) {
      if (event.pointerId !== pointer) return;
      const drop = active && targetAt(event);
      cancel();
      if (!active) return;
      const block = (click: MouseEvent) => { click.preventDefault(); click.stopImmediatePropagation(); };
      window.addEventListener("click", block, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", block, true), 0);
      if (drop) o.move(client(), source, drop.id, drop.zone);
    }
    cancelDrag = cancel;
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", end, true);
    window.addEventListener("pointercancel", cancel, true);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", key);
  }
  function drag(id: string) {
    return {
      "data-rail-id": id,
      get "data-moving"() { return moving() === id ? "" : undefined; },
      get "data-drop"() { return hover()?.id === id ? hover()?.zone : undefined; },
      onDragStart(e: DragEvent) { e.preventDefault(); },
      onPointerDown(e: PointerEvent) { startDrag(e, id); },
    };
  }
  function Activity(p: { servers: Server[] }) {
    const activity = createMemo(() => {
      let icon = "";
      for (const server of p.servers) {
        for (const channel of server.channels) {
          if (!channel.voiceParticipants.size || !channel.havePermission("ViewChannel")) continue;
          for (const peer of channel.voiceParticipants.values()) {
            if (peer.isScreensharing()) return "screen_share";
            if (peer.isCamera()) icon = "videocam";
            else if (!icon) icon = "volume_up";
          }
        }
      }
      return icon;
    });
    return <Show when={activity()}>{icon =>
      <span class="rail-activity" role="img" aria-label={icon()==="screen_share" ? "Screen sharing" : icon()==="videocam" ? "Camera active" : "In voice"}>
        <Symbol size={12} fill>{icon()}</Symbol>
      </span>
    }</Show>;
  }
  function tile(item: Server) {
    return (
      <div class="rail-unit" {...drag(item.id)}>
        {props.children({ item })}
        <Activity servers={[item]} />
      </div>
    );
  }
  function Group(p: { id: string }) {
    const current = () => folder(p.id)!;
    const servers = createMemo(() =>
      props.servers.filter((s) => current()?.ids.includes(s.id)),
    );
    const label = () =>
      current()?.name ||
      servers()
        .map((s) => s.name)
        .join(", ");
    const active = () => servers().some((s) => s.id === props.selected);
    const expanded = () => state.layout.getSectionState("rail:" + p.id, false);
    const unread = () => servers().some((s) => s.unread && !n.isMuted(s));
    const count = createMemo(() =>
      servers().reduce((sum, s) => sum + serverCount(client(), state, s), 0),
    );
    async function privacy(prefix: string, allowed: boolean) {
      const values = Object.fromEntries(
        servers().map((s) => [prefix + s.id, allowed ? "allow" : "deny"]),
      );
      try {
        await client().api.post("/sync/settings/set", {
          timestamp: Date.now(),
          ...values,
        });
      } catch (e) {
        showError(e);
      }
    }
    const menu = () => (
      <ContextMenu>
        <Item
          icon={Read}
          onClick={() =>
            Promise.all(servers().map((s) => s.ack())).catch(showError)
          }
        >
          Mark folder as read
        </Item>
        <ContextMenuDivider />
        <Sub symbol={Mute} buttonContent="Mute servers">
          <For
            each={
              [
                [15, "15 minutes"],
                [60, "1 hour"],
                [480, "8 hours"],
                [-1, "Until I turn it back on"],
                [0, "Unmute all"],
              ] as const
            }
          >
            {([minutes, title]) => (
              <Item
                onClick={() =>
                  servers().forEach((s) =>
                    n.setServerMute(
                      s,
                      minutes === 0
                        ? undefined
                        : minutes < 0
                          ? {}
                          : { until: Date.now() + minutes * 60000 },
                    ),
                  )
                }
              >
                {title}
              </Item>
            )}
          </For>
        </Sub>
        <Sub symbol={Bell} buttonContent="Notifications">
          <For each={["all", "mention", "none"] as const}>
            {(level) => (
              <Item
                onClick={() => servers().forEach((s) => n.setServer(s, level))}
              >
                {
                  {
                    all: "All messages",
                    mention: "Only mentions",
                    none: "Nothing",
                  }[level]
                }
              </Item>
            )}
          </For>
        </Sub>
        <Sub symbol={Shield} buttonContent="Privacy">
          <For each={["member", "bot"]}>
            {(kind) => (
              <For each={[true, false]}>
                {(yes) => (
                  <Item
                    onClick={() => void privacy(kind + "_dm_", yes)}
                  >
                    {yes ? "Allow" : "Block"} {kind} DMs
                  </Item>
                )}
              </For>
            )}
          </For>
        </Sub>
        <ContextMenuDivider />
        <Item icon={Folder} onClick={() => edit(p.id)}>
          Folder settings
        </Item>
      </ContextMenu>
    );
    return (
      <div
        class="rail-folder"
        data-open={expanded() ? "" : undefined}
        style={{ "--folder": current()?.color }}
      >
        <div class="rail-unit" {...drag(p.id)}>
          <button
            type="button"
            class="rail-cover"
            use:floating={{
              contextMenu: menu,
              tooltip: { content: label(), placement: "right" },
            }}
            aria-expanded={expanded()}
            aria-label={label()}
            onClick={() => state.layout.toggleSectionState("rail:" + p.id)}
            data-selected={!expanded() && active() ? "" : undefined}
            data-unread={!expanded() && unread() ? "" : undefined}
          >
            <Show
              when={expanded() || current()?.showIcon}
              fallback={
                <span class="rail-mini">
                  <For each={servers().slice(0, 4)}>
                    {(s) => (
                      <Avatar
                        shape="rounded-square"
                        size={16}
                        src={s.iconURL}
                        fallback={s.name}
                      />
                    )}
                  </For>
                </span>
              }
            >
              <Symbol size={24} fill>
                {current()?.icon ?? "folder"}
              </Symbol>
            </Show>
            <Show when={!expanded()}><Activity servers={servers()} /></Show>
            <Show when={!expanded() && count()}>
              <b>{countLabel(count())}</b>
            </Show>
          </button>
        </div>
        <Show when={expanded()}>
          <For each={servers()}>{tile}</For>
        </Show>
      </div>
    );
  }
  return (
    <>
      <Portal>
        <div ref={preview} class="rail-drag-preview" aria-hidden="true" hidden={!moving()}>
          <Show when={moving()}>
            <Show when={previewFolder()} keyed fallback={
              <Show when={previewServers()[0]} keyed>{s =>
                <Avatar shape="rounded-square" size={34} src={s.iconURL} fallback={s.name} />
              }</Show>
            }>{group =>
              <div class="rail-drag-folder" style={{ "--folder": group.color }}>
                <Show when={group.showIcon || state.layout.getSectionState("rail:" + group.id, false)}
                  fallback={<For each={previewServers().slice(0, 4)}>{s =>
                    <Avatar shape="rounded-square" size={14} src={s.iconURL} fallback={s.name} />
                  }</For>}>
                  <Symbol size={22} fill>{group.icon}</Symbol>
                </Show>
              </div>
            }</Show>
            <strong>{previewFolder()?.name || previewServers().map(s => s.name).join(", ")}</strong>
          </Show>
        </div>
      </Portal>
      <For each={ids()}>
        {(id) => (
          <Show
            when={folder(id)}
            fallback={
              <Show when={client().servers.get(id)} keyed>
                {tile}
              </Show>
            }
          >
            <Group id={id} />
          </Show>
        )}
      </For>
      <Show when={folder(editing() ?? "")} keyed>
        {(f) => <FolderEditor folder={f} close={() => edit()} />}
      </Show>
    </>
  );
}
