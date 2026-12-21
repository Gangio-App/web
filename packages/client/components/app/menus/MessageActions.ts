import { useLingui } from "@lingui-solid/solid/macro";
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

export function useMessagePrompt() {
  const { t } = useLingui();
  return function messagePrompt(message: Message, action: "pin" | "translate" | "bookmark", accept: () => void) {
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
    title.textContent = translate ? t`Translate message` : save ? t`Bookmark message` : t`Pin message`;
    dialog.setAttribute("aria-label", title.textContent);
    description.textContent = translate ? t`Open the selected service in a new tab and share this text with it.`
      : save ? t`Search Saved Notes for Bookmark, the author or channel. The link needs access to the original message.` : t`Pin this message for everyone in the channel?`;
    const author = document.createElement("strong");
    author.textContent = message.author?.displayName ?? "";
    preview.append(author, document.createTextNode(message.content || t`Attachment`));
    cancel.textContent = t`Cancel`;
    submit.textContent = translate ? t`Translate` : save ? t`Save` : t`Pin`;
    dialog.append(title, description, preview);
    if (translate) {
      select.setAttribute("aria-label", t`Translation service`);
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
  };
}
