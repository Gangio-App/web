import type { Message } from "stoat.js";

const translators = [
  ["Google Translate", "https://translate.google.com/?sl=auto&op=translate&text="],
  ["DeepL", "https://www.deepl.com/translator#auto/auto/"],
  ["Bing Translator", "https://www.bing.com/translator/?text="],
  ["Yandex Translate", "https://translate.yandex.com/?text="],
  ["Reverso", "https://www.reverso.net/text-translation#sl=auto&tl=eng&text="],
  ["Linguee", "https://www.linguee.com/english-german/search?source=auto&query="],
  ["Papago", "https://papago.naver.com/?st="],
] as const;

export function messagePrompt(message: Message, action: "pin" | "translate" | "bookmark", accept: () => void) {
  const dialog = document.createElement("dialog");
  dialog.className = "gangio-message-prompt";
  const title = document.createElement("h2");
  const description = document.createElement("p");
  const preview = document.createElement("blockquote");
  const tools = document.createElement("footer");
  const select = document.createElement("select");
  const cancel = document.createElement("button");
  const submit = document.createElement("button");
  const translate = action === "translate";
  const save = action === "bookmark";
  title.textContent = translate ? "Translate message" : save ? "Bookmark message" : "Pin message";
  dialog.setAttribute("aria-label", title.textContent);
  description.textContent = translate ? "Open the selected service in a new tab and share this text with it."
    : save ? "Save a link to this message in your Saved Notes." : "Pin this message for everyone in the channel?";
  const author = document.createElement("strong");
  author.textContent = message.author?.displayName ?? "";
  preview.append(author, document.createTextNode(message.content || "Attachment"));
  cancel.textContent = "Cancel";
  submit.textContent = translate ? "Translate" : save ? "Save" : "Pin";
  dialog.append(title, description, preview);
  if (translate) {
    select.setAttribute("aria-label", "Translation service");
    for (const [name] of translators) select.add(new Option(name));
    dialog.append(select);
  }
  tools.append(cancel, submit);
  dialog.append(tools);
  cancel.onclick = () => dialog.close();
  submit.onclick = () => {
    dialog.close();
    if (translate) {
      const url = translators[select.selectedIndex][1] + encodeURIComponent(message.content);
      window.open(url, "_blank", "noopener,noreferrer");
    } else accept();
  };
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}
