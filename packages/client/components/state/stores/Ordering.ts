import { isThread } from "@revolt/common/lib/threads";
import { batch } from "solid-js";
import { Client } from "stoat.js";
import {
  type DropZone,
  type RailFolder,
  makeFolder,
  moveRail,
  normalizeFolders,
} from "./rail";

import { State } from "..";

import { AbstractStore } from ".";

export interface TypeOrdering {
  /**
   * Ordered list of server IDs
   */
  servers: string[];
  folders: RailFolder[];
  pinnedDMs: string[];
  hideDownload: boolean;
}

/**
 * Handles ordering of items in the app interface.
 */
export class Ordering extends AbstractStore<"ordering", TypeOrdering> {
  /**
   * Construct store
   * @param state State
   */
  constructor(state: State) {
    super(state, "ordering");
    this.setServerOrder = this.setServerOrder.bind(this);
  }

  /**
   * Hydrate external context
   */
  hydrate(): void {
    /** nothing needs to be done */
  }

  /**
   * Generate default values
   */
  default(): TypeOrdering {
    return {
      servers: [],
      folders: [],
      pinnedDMs: [],
      hideDownload: false,
    };
  }

  /**
   * Validate the given data to see if it is compliant and return a compliant object
   */
  clean(input: Partial<TypeOrdering>): TypeOrdering {
    const ordering: TypeOrdering = this.default();

    if (Array.isArray(input.servers)) {
      for (const serverId of input.servers) {
        if (typeof serverId === "string") {
          ordering.servers.push(serverId);
        }
      }
    }

    if (Array.isArray(input.pinnedDMs)) ordering.pinnedDMs = input.pinnedDMs.filter(id => typeof id === "string");
    ordering.folders = normalizeFolders(input.folders);
    ordering.hideDownload = input.hideDownload === true;
    return ordering;
  }

  /**
   * All known servers with ordering applied
   * @returns List of Server objects
   */
  orderedServers(client: Client) {
    const known = new Set(client?.servers.keys() ?? []);
    const ordered = [...this.get().servers];

    const out = [];
    for (const id of ordered) {
      if (known.delete(id)) {
        out.push(client!.servers.get(id)!);
      }
    }

    for (const id of known) {
      out.push(client!.servers.get(id)!);
    }

    return out;
  }

  /**
   * Set server ordering
   * @param ids List of IDs
   */
  isPinnedDM(id: string) {
    return this.get().pinnedDMs?.includes(id) ?? false;
  }
  toggleDM(id: string) {
    const ids = this.get().pinnedDMs ?? [];
    this.set("pinnedDMs", ids.includes(id) ? ids.filter(item => item !== id) : [...ids, id]);
  }
  folders() {
    return this.get().folders ?? [];
  }
  hiddenDownload() {
    return !!this.get().hideDownload;
  }
  hideDownload(value: boolean) {
    this.set("hideDownload", value);
  }
  saveFolders(folders: RailFolder[]) {
    this.set("folders", normalizeFolders(folders));
  }
  move(client: Client, source: string, target: string, zone: DropZone) {
    const order = this.orderedServers(client).map((s) => s.id);
    const newRail = moveRail(order, this.folders(), source, target, zone);
    if (newRail.order === order) return;
    batch(() => {
      this.setServerOrder(newRail.order);
      this.saveFolders(newRail.folders);
    });
  }
  ungroup(client: Client, id: string) {
    const parent = this.folders().find((f) => f.ids.includes(id));
    if (!parent) return;
    if (parent.ids.length === 1)
      this.saveFolders(this.folders().filter((f) => f.id !== parent.id));
    else this.move(client, id, parent.id, "after");
  }
  newFolder(client: Client, id: string, name: string) {
    const folder = makeFolder([id], name);
    batch(() => {
      this.ungroup(client, id);
      this.saveFolders([...this.folders(), folder]);
    });
    window.dispatchEvent(
      new CustomEvent("edit-rail-folder", { detail: folder.id }),
    );
  }
  setServerOrder(ids: string[]) {
    this.set("servers", ids);
  }

  /**
   * All known active DM conversations ordered by last updated
   * @returns List of Channel objects
   */
  orderedConversations(client: Client) {
    return (
      client.channels
        .toList()
        .filter(
          (channel) =>
            (channel.type === "DirectMessage" && channel.active) ||
            // private threads are groups too, but they live in their server
            (channel.type === "Group" && !isThread(channel)),
        )
        .sort((a, b) => Number(this.isPinnedDM(b.id)) - Number(this.isPinnedDM(a.id)) || +b.updatedAt - +a.updatedAt) ?? []
    );
  }
}
