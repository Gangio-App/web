import { createSignal } from "solid-js";

import type { Channel, Client, Server } from "stoat.js";

/**
 * Dragging people onto voice channels (Discord's "Move Members").
 *
 * - Someone already in voice in this server is moved to the channel.
 *   The server checks Move Members and that the mover can Connect there,
 *   so this also gets people into locked channels they can't join themselves.
 * - Someone not in voice gets an invite to the channel in their DMs.
 */

export interface DraggedUser {
  id: string;
  serverId: string;
  name: string;
  avatar?: string;
}

const MIME = "application/x-gangio-user";

const [draggedUser, setDraggedUser] = createSignal<DraggedUser>();

/** The person being dragged right now, if any */
export { draggedUser };

/** Whether we can drag people around in this server */
export const canMoveMembers = (server?: Server) =>
  !!server?.havePermission("MoveMembers");

/** The voice channel (in this server) the user is connected to */
export const voiceChannelOf = (server: Server | undefined, userId: string) =>
  server?.channels.find((channel) => channel.voiceParticipants?.has(userId));

/**
 * Start dragging a person: a small avatar chip follows the cursor
 */
export function startUserDrag(event: DragEvent, user: DraggedUser) {
  const dt = event.dataTransfer;
  if (!dt) return;

  dt.effectAllowed = "move";
  dt.setData(MIME, JSON.stringify(user));
  dt.setData("text/plain", user.name);

  const ghost = document.createElement("div");
  Object.assign(ghost.style, {
    position: "fixed",
    top: "-1000px",
    left: "-1000px",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "4px 12px 4px 4px",
    borderRadius: "999px",
    font: "600 13px Inter, system-ui, sans-serif",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "0 0 0 2px var(--md-sys-color-primary), 0 8px 20px rgba(0,0,0,0.25)",
    pointerEvents: "none",
  } satisfies Partial<CSSStyleDeclaration>);

  if (user.avatar) {
    const img = document.createElement("img");
    img.src = user.avatar;
    Object.assign(img.style, {
      width: "24px",
      height: "24px",
      borderRadius: "50%",
      objectFit: "cover",
    });
    ghost.appendChild(img);
  }

  const name = document.createElement("span");
  name.textContent = user.name;
  ghost.appendChild(name);

  document.body.appendChild(ghost);
  dt.setDragImage(ghost, 16, 16);
  setTimeout(() => ghost.remove(), 0);

  setDraggedUser(user);
}

/** Dragging finished (dropped or cancelled) */
export const endUserDrag = () => setDraggedUser(undefined);

/** Whether a drag event carries a person */
export const isUserDrag = (event: DragEvent) =>
  !!event.dataTransfer?.types.includes(MIME);

/** The person carried by a drop event */
export function readUserDrag(event: DragEvent): DraggedUser | undefined {
  try {
    return JSON.parse(event.dataTransfer?.getData(MIME) || "null") ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Move `userId` into `channel`, or invite them if they aren't in voice.
 * @param inviteText Message sent to people who aren't in voice (already translated)
 */
export async function moveOrInvite(
  client: Client,
  channel: Channel,
  userId: string,
  inviteText: string,
): Promise<"moved" | "invited" | "already"> {
  const server = channel.server;
  const current = voiceChannelOf(server, userId);

  if (current?.id === channel.id) return "already";

  if (current) {
    await client.api.patch(
      `/servers/${server!.id as ""}/members/${userId as ""}`,
      { voice_channel: channel.id },
    );
    return "moved";
  }

  const user = client.users.get(userId);
  if (!user) throw new Error("unknown user");
  const dm = await user.openDM();
  await dm.sendMessage(`${inviteText} <#${channel.id}>`);
  return "invited";
}
