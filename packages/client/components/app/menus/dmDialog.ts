import type { Channel, User } from "stoat.js";
import { fetchNote, saveNote } from "@revolt/common/lib/gangio";

// This dialog outlives the floating menu that launched it.
export function dmDialog(kind: "delete" | "note", channel: Channel, user: User,
  owner: string, token: string | undefined, current: () => string | undefined) {
  if (channel.type !== "DirectMessage" || channel.recipient?.id !== user.id) return;
  const deleting = kind === "delete";
  const dialog = document.createElement("dialog");
  dialog.className = "gangio-message-prompt";
  const heading = document.createElement("h2");
  heading.textContent = deleting ? "Delete my messages?" : "Private note";
  dialog.setAttribute("aria-label", heading.textContent);
  const info = document.createElement("p");
  info.textContent = deleting
    ? "Permanently delete all your messages in the DM with @" + user.username + " for both of you? Their messages will stay. This cannot be undone."
    : "Only you can see this note about @" + user.username + ".";
  const note = document.createElement("textarea");
  note.maxLength = 256;
  note.rows = 4;
  note.placeholder = "Loading note…";
  note.setAttribute("aria-label", "Private note");
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const footer = document.createElement("footer");
  const cancel = document.createElement("button");
  const confirm = document.createElement("button");
  cancel.textContent = "Cancel";
  confirm.textContent = deleting ? "Delete my messages" : "Save";
  if (deleting) confirm.style.background = "var(--md-sys-color-error)";
  footer.append(cancel, confirm);
  dialog.append(heading, info);
  if (!deleting) dialog.append(note);
  dialog.append(status, footer);
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  cancel.onclick = () => dialog.close();
  dialog.showModal();
  cancel.focus();
  if (!deleting) {
    confirm.disabled = note.disabled = true;
    fetchNote(token, user.id).then(({text}) => {
      if (!dialog.open || current() !== owner) return;
      note.value = text;
      note.placeholder = "Add a note";
      confirm.disabled = note.disabled = false;
      note.focus();
    }).catch(() => { status.textContent = "Could not load this note. Reopen to retry."; });
  }
  let count = 0;
  confirm.onclick = async () => {
    if (confirm.disabled || current() !== owner) return dialog.close();
    confirm.disabled = note.disabled = true;
    try {
      if (!deleting) {
        await saveNote(token, user.id, note.value.trim());
        return dialog.close();
      }
      cancel.textContent = "Stop";
      status.textContent = "Checking messages…";
      let before: string | undefined;
      while (dialog.open && current() === owner) {
        const page = await channel.fetchMessages({ limit: 100, sort: "Latest", before });
        if (!page.length) break;
        const oldest = page.map(m => m.id).sort()[0];
        if (before && oldest >= before) throw Error("Invalid page");
        before = oldest;
        for (const m of page) {
          if (!dialog.open || current() !== owner) return dialog.close();
          if (m.channelId !== channel.id || m.authorId !== owner || m.systemMessage) continue;
          await m.delete();
          status.textContent = "Messages deleted: " + ++count;
          await new Promise(resolve => setTimeout(resolve, 1100));
        }
      }
      confirm.remove();
      cancel.textContent = "Done";
      status.textContent = "Finished. Messages deleted: " + count;
    } catch {
      status.textContent = deleting ? "Stopped after " + count + " deletions. Retry to continue." : "Could not save your note. Try again.";
      confirm.disabled = note.disabled = false;
      cancel.textContent = "Cancel";
    }
  };
}
