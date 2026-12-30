import { For, Show, createSignal, createUniqueId, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";
import { i18n } from "@lingui/core";
import { resourceMode, selectMode, type ResourceMode } from "@revolt/common/lib/resourceMode";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import "./resource-selector.css";

const modes: ResourceMode[] = ["balanced", "gaming", "eco"];
const icons: Record<ResourceMode, string> = { balanced: "tune", gaming: "sports_esports", eco: "eco" };
const labels: Record<string, string[]> = {
  en: ["Performance", "Balanced", "Gaming", "Eco", "Full visuals and faster chat switching.", "30 FPS rooms, lighter previews and hover-only nameplates.", "20 FPS rooms, still stickers and fewer cached chats."],
  tr: ["Performans", "Dengeli", "Oyun", "Tasarruf", "Tüm efektler ve hızlı sohbet geçişleri.", "Odalarda 30 FPS, hafif önizlemeler ve üzerine gelince oynayan isim plakaları.", "Odalarda 20 FPS, sabit çıkartmalar ve daha küçük sohbet önbelleği."],
  de: ["Leistung", "Ausgewogen", "Gaming", "Eco", "Alle Effekte und schneller Chatwechsel.", "Räume mit 30 FPS, kleinere Vorschauen und Namensschilder bei Mausbewegung.", "Räume mit 20 FPS, statische Sticker und weniger Chats im Cache."],
  pl: ["Wydajność", "Zrównoważony", "Gra", "Eko", "Wszystkie efekty i szybka zmiana czatu.", "Pokoje 30 FPS, mniejsze podglądy i animacje tabliczek po najechaniu.", "Pokoje 20 FPS, statyczne naklejki i mniej czatów w pamięci."],
  ru: ["Производительность", "Баланс", "Игра", "Эко", "Все эффекты и быстрое переключение чатов.", "Комнаты 30 FPS, лёгкие превью и анимация табличек при наведении.", "Комнаты 20 FPS, статичные стикеры и меньше чатов в кеше."],
};

export function ResourceSelector() {
  const id = createUniqueId();
  let trigger!: HTMLButtonElement;
  let panel!: HTMLDivElement;
  const [locale, setLocale] = createSignal(i18n.locale);
  const text = () => labels[locale().split(/[-_]/)[0]] ?? labels.en;
  const [open, setOpen] = createSignal(false);
  const label = () => text()[0] + " · " + text()[1 + modes.indexOf(resourceMode())];
  function position() {
    const rect = trigger.getBoundingClientRect();
    panel.style.left = Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, rect.right - panel.offsetWidth)) + "px";
    panel.style.top = Math.max(8, Math.min(innerHeight - panel.offsetHeight - 8, rect.top - panel.offsetHeight - 8)) + "px";
  }
  onMount(() => {
    const unsubscribe = i18n.on("change", () => setLocale(i18n.locale));
    const resize = new ResizeObserver(position);
    function toggle() {
      const active = panel.matches(":popover-open");
      setOpen(active);
      resize.disconnect();
      window.removeEventListener("resize", position);
      if (!active) return;
      position();
      resize.observe(panel);
      window.addEventListener("resize", position);
      panel.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    }
    panel.setAttribute("popover", "auto");
    trigger.setAttribute("popovertarget", id);
    panel.addEventListener("toggle", toggle);
    onCleanup(() => {
      unsubscribe();
      resize.disconnect();
      panel.removeEventListener("toggle", toggle);
      window.removeEventListener("resize", position);
    });
  });
  return <>
    <button ref={trigger} type="button" class="tool performance" data-mode={resourceMode()}
      aria-label={label()} aria-expanded={open()} aria-controls={id} aria-haspopup="dialog"
      use:floating={{ tooltip: open() ? undefined : { placement: "top", content: label() } }}>
      <Symbol size={20}>{icons[resourceMode()]}</Symbol>
    </button>
    <Portal>
      <div id={id} ref={panel} class="gangio-resources" role="dialog" aria-label={text()[0]}>
        <div class="resource-heading">
          <strong>{text()[0]}</strong>
          <button type="button" aria-label={i18n._("Close")} onClick={() => { panel.hidePopover(); trigger.focus(); }}>
            <Symbol size={17}>close</Symbol>
          </button>
        </div>
        <For each={modes}>{(mode, index) =>
          <button type="button" class="resource-option" data-mode={mode}
            aria-pressed={resourceMode() === mode} onClick={() => selectMode(mode)}>
            <span class="resource-icon"><Symbol size={19}>{icons[mode]}</Symbol></span>
            <span><b>{text()[1 + index()]}</b><small>{text()[4 + index()]}</small></span>
            <Show when={resourceMode() === mode}>
              <span class="resource-check"><Symbol size={14}>check</Symbol></span>
            </Show>
          </button>}
        </For>
      </div>
    </Portal>
  </>;
}
