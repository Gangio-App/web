import { For, Show, createSignal, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";
import { i18n } from "@lingui/core";
import { resourceMode, selectMode, type ResourceMode } from "@revolt/common/lib/resourceMode";
import { streamHealth } from "@revolt/rtc/streamPerformance";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import "./resource-selector.css";

const modes: ResourceMode[] = ["balanced", "gaming", "eco"];
const labels: Record<string, string[]> = {
  en: ["Performance", "Balanced", "Gaming", "Eco", "Full visuals and faster chat switching.", "30 FPS rooms, lighter previews and hover-only nameplates.", "20 FPS rooms, still stickers and fewer cached chats.", "App renderer", "Voice and outgoing stream settings stay unchanged."],
  tr: ["Performans", "Dengeli", "Oyun", "Tasarruf", "Tüm efektler ve hızlı sohbet geçişleri.", "Odalarda 30 FPS, hafif önizlemeler ve üzerine gelince oynayan isim plakaları.", "Odalarda 20 FPS, sabit çıkartmalar ve daha küçük sohbet önbelleği.", "Uygulama arayüzü", "Ses ve yayın ayarların değişmez."],
  de: ["Leistung", "Ausgewogen", "Gaming", "Eco", "Alle Effekte und schneller Chatwechsel.", "Räume mit 30 FPS, kleinere Vorschauen und Namensschilder bei Mausbewegung.", "Räume mit 20 FPS, statische Sticker und weniger Chats im Cache.", "App-Oberfläche", "Sprach- und Sendeeinstellungen bleiben gleich."],
  pl: ["Wydajność", "Zrównoważony", "Gra", "Eko", "Wszystkie efekty i szybka zmiana czatu.", "Pokoje 30 FPS, mniejsze podglądy i animacje tabliczek po najechaniu.", "Pokoje 20 FPS, statyczne naklejki i mniej czatów w pamięci.", "Interfejs", "Ustawienia głosu i transmisji pozostają bez zmian."],
  ru: ["Производительность", "Баланс", "Игра", "Эко", "Все эффекты и быстрое переключение чатов.", "Комнаты 30 FPS, лёгкие превью и анимация табличек при наведении.", "Комнаты 20 FPS, статичные стикеры и меньше чатов в кеше.", "Интерфейс", "Настройки голоса и трансляции не меняются."],
};

export function ResourceSelector() {
  let trigger!: HTMLButtonElement;
  let panel!: HTMLDivElement;
  const [locale, setLocale] = createSignal(i18n.locale);
  const text = () => labels[locale().split(/[-_]/)[0]] ?? labels.en;
  const [open, setOpen] = createSignal(false);
  const [metrics, setMetrics] = createSignal<string>();
  const label = () => text()[0] + " · " + text()[1 + modes.indexOf(resourceMode())];
  function position() {
    const rect = trigger.getBoundingClientRect();
    panel.style.left = Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, rect.right - panel.offsetWidth)) + "px";
    panel.style.top = Math.max(8, Math.min(innerHeight - panel.offsetHeight - 8, rect.top - panel.offsetHeight - 8)) + "px";
  }
  onMount(() => {
    const unsubscribe = i18n.on("change", () => setLocale(i18n.locale));
    let timer: ReturnType<typeof setInterval> | undefined;
    const sample = () => {
      if (!document.hidden) window.dispatchEvent(new Event("gangio:sample"));
    };
    const update = (e: Event) => {
      const pair = (e as CustomEvent).detail;
      if (Array.isArray(pair) && pair.length === 2 && pair.every(Number.isFinite))
        setMetrics(pair[0] + " MiB · " + pair[1] + "% CPU");
    };
    const resize = new ResizeObserver(position);
    function toggle() {
      const active = panel.matches(":popover-open");
      setOpen(active);
      clearInterval(timer);
      resize.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("gangio:metrics", update);
      if (!active) return;
      resize.observe(panel);
      window.addEventListener("resize", position);
      window.addEventListener("gangio:metrics", update);
      setMetrics(undefined);
      sample();
      timer = setInterval(sample, 2500);
      panel.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    }
    panel.setAttribute("popover", "auto");
    panel.addEventListener("toggle", toggle);
    onCleanup(() => {
      unsubscribe();
      clearInterval(timer);
      resize.disconnect();
      panel.removeEventListener("toggle", toggle);
      window.removeEventListener("resize", position);
      window.removeEventListener("gangio:metrics", update);
    });
  });
  return <>
    <button ref={trigger} type="button" class="tool performance" title={label()}
      aria-label={label()} aria-pressed={resourceMode() !== "balanced"} aria-expanded={open()}
      aria-haspopup="dialog" onClick={() => {
        panel.togglePopover();
        if (panel.matches(":popover-open")) position();
      }}>
      <Symbol size={20} fill={resourceMode() !== "balanced"}>sports_esports</Symbol>
    </button>
    <Portal>
      <div ref={panel} class="gangio-resources" role="dialog" aria-label={text()[0]}>
        <strong>{text()[0]}</strong>
        <For each={modes}>{(mode, index) =>
          <button type="button" aria-pressed={resourceMode() === mode} onClick={() => selectMode(mode)}>
            <Symbol size={21}>{["tune", "sports_esports", "eco"][index()]}</Symbol>
            <span><b>{text()[1 + index()]}</b><small>{text()[4 + index()]}</small></span>
            <Show when={resourceMode() === mode}><Symbol size={18}>check</Symbol></Show>
          </button>}
        </For>
        <footer>
          <Show when={metrics()}><b>{text()[7]} · {metrics()}</b></Show>
          <Show when={open() && streamHealth()}><div>{streamHealth()}</div></Show>
          {text()[8]}
        </footer>
      </div>
    </Portal>
  </>;
}
