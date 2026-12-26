import { For } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import tv from "./stream-tv.svg";
export const tiers = [
  ["Newcomer",1, -60], ["Fledgling",5,-160], ["Breakout",20,-125], ["Standout",75,-88],
  ["Headliner",150,-35], ["Superstar",300,0], ["Icon",600,55], ["Legend",1000,145],
] as const;
export function streamTier(seconds:number) {
  return tiers.reduce<number>((level,[,hours],i) => seconds >= hours*3600 ? i : level,-1);
}
export const streamArt = (level:number) => ({
  src:tv, filter:level < 0 ? "grayscale(1)" : "hue-rotate("+tiers[level][2]+"deg)"
});

export function streamText(locale = "en") {
  switch (locale.split("-")[0]) {
    case "tr": return ["En az bir kişi ekran paylaşımını izlerken geçen süre bu rozete sayılır.", "Sonraki seviye", "En yüksek seviye"];
    case "de": return ["Die Zeit zählt, wenn mindestens eine Person deine Bildschirmübertragung sieht.", "Nächste Stufe", "Höchste Stufe"];
    case "pl": return ["Czas liczy się, gdy co najmniej jedna osoba ogląda Twój ekran.", "Następny poziom", "Najwyższy poziom"];
    case "ru": return ["Время засчитывается, когда хотя бы один человек смотрит вашу трансляцию экрана.", "Следующий уровень", "Высший уровень"];
    default: return ["Share your screen with at least one viewer to level up this badge.", "Next level", "Max level"];
  }
}

export function streamDuration(seconds: number, locale = "en") {
  const hours = Math.floor(seconds/3600), mins = Math.floor(seconds/60)%60;
  const unit = (value:number, unit:string) => new Intl.NumberFormat(locale || "en",{style:"unit",unit,unitDisplay:"long"}).format(value);
  return [hours ? unit(hours,"hour") : "", mins || !hours ? unit(mins,"minute") : ""].filter(Boolean).join(" ");
}

export function StreamProgress(props:{seconds:number}) {
  const {t,i18n} = useLingui();
  const level = () => streamTier(props.seconds);
  const next = () => tiers[level()+1];
  const base = () => tiers[level()]?.[1] || 0;
  const percent = () => next() ? Math.max(0,100*(props.seconds/3600-base())/(next()[1]-base())) : 100;
  const copy = () => streamText(i18n().locale);
  return <div style={{display:"grid",gap:"12px","min-width":"0"}}>
    <strong style={{"font-size":"18px"}}>{t`Streaming`} · {streamDuration(props.seconds,i18n().locale)}</strong>
    <div role="progressbar" aria-label={t`Streaming`} aria-valuenow={Math.round(percent())} style={{height:"8px",background:"var(--md-sys-color-surface-container-highest)","border-radius":"8px",overflow:"hidden"}}>
      <div style={{width:percent()+"%",height:"100%",background:"linear-gradient(90deg,#7954ff,#b69aff)"}} />
    </div>
    <div style={{"font-size":"13px"}}>{next() ? copy()[1]+" · "+next()[0]+" ("+streamDuration(next()[1]*3600-props.seconds+59,i18n().locale)+")" : copy()[2]}</div>
    <div style={{display:"grid","grid-template-columns":"repeat(auto-fit,minmax(min(100%,94px),1fr))",gap:"8px"}}>
      <For each={tiers}>{([name,hours],i) =>
        <div style={{display:"grid","justify-items":"center",gap:"4px",padding:"10px 0","font-size":"12px","border-radius":"14px",background:i()===level()?"#906aff26":"var(--md-sys-color-surface-container)",border:i()===level()?"1px solid #977aff":"1px solid transparent"}}>
          <img width="42" height="42" src={tv} alt="" style={{filter:streamArt(i()).filter,opacity:i()>level()?0.45:1}} />
          <b>{name}</b><span>{hours}h</span>
        </div>}
      </For>
    </div>
  </div>;
}
