import Folder from "@material-design-icons/svg/outlined/folder.svg?component-solid";
import Bell from "@material-design-icons/svg/outlined/notifications_active.svg?component-solid";
import Settings from "@material-design-icons/svg/outlined/settings.svg?component-solid";
import Eye from "@material-design-icons/svg/outlined/visibility_off.svg?component-solid";
import { useClient } from "@revolt/client";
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
  let source = "";
  const [hover, setHover] = createSignal<{ id: string; zone: DropZone }>();
  function zone(e: DragEvent, id: string): DropZone {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const y = (e.clientY - rect.top) / rect.height;
    if (folder(source)) return y < 0.5 ? "before" : "after";
    return y < 0.24 ? "before" : y > 0.76 ? "after" : "inside";
  }
  function drag(id: string) {
    return {
      draggable: true,
      get "data-drop"() {
        return hover()?.id === id ? hover()?.zone : undefined;
      },
      onDragStart(e: DragEvent) {
        e.stopPropagation();
        source = id;
        e.dataTransfer!.effectAllowed = "move";
        e.dataTransfer!.setData("application/x-gangio-rail", id);
      },
      onDragOver(e: DragEvent) {
        if (source && source !== id) {
          e.preventDefault();
          setHover({ id, zone: zone(e, id) });
        }
      },
      onDragLeave() {
        if (hover()?.id === id) setHover();
      },
      onDragEnd() {
        source = "";
        setHover();
      },
      onDrop(e: DragEvent) {
        if (!source) return;
        e.preventDefault();
        o.move(client(), source, id, zone(e, id));
        source = "";
        setHover();
      },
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
    const count = () =>
      servers().reduce((a, s) => a + (n.isMuted(s) ? 0 : s.mentions.length), 0);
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
          icon={Eye}
          onClick={() =>
            Promise.all(servers().map((s) => s.ack())).catch(showError)
          }
        >
          Mark folder as read
        </Item>
        <ContextMenuDivider />
        <Sub symbol={Bell} buttonContent="Mute servers">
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
                icon={Bell}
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
                icon={Bell}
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
        <Sub symbol={Settings} buttonContent="Privacy">
          <For each={["member", "bot"]}>
            {(kind) => (
              <For each={[true, false]}>
                {(yes) => (
                  <Item
                    icon={Settings}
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
            <Show when={!expanded() && count() > 0}>
              <b>{count() > 99 ? "99+" : count()}</b>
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
