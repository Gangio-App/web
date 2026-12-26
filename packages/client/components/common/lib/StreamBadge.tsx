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

export function StreamProgress(props:{seconds:number}) {
  const {t} = useLingui();
  const level = () => streamTier(props.seconds);
  const next = () => tiers[level()+1]?.[1];
  const base = () => tiers[level()]?.[1] || 0;
  const time = (s:number) => Math.floor(s/3600)+"h "+Math.floor(s%3600/60)+"m";
  return <section style={{background:"var(--md-sys-color-surface-container-high)",padding:"14px","border-radius":"16px", display:"grid",gap:"10px"}}>
    <div style={{display:"flex",gap:"12px","align-items":"center"}}>
      <img width="58" height="58" src={tv} style={{filter:streamArt(level()).filter}} alt="" />
      <div><strong>{t`Streaming`} · {time(props.seconds)}</strong>
        <div style={{"font-size":"13px"}}>{next() ? t`Next level`+" · "+tiers[level()+1][0]+" ("+time(next()*3600-props.seconds+59)+")" : t`Max level`}</div>
      </div>
    </div>
    <progress aria-label={t`Streaming`} style={{width:"100%", "accent-color":"#9877ff"}} max={next() ? next()-base() : 1} value={next() ? props.seconds/3600-base() : 1} />
    <div style={{display:"grid","grid-template-columns":"repeat(auto-fit,minmax(70px,1fr))",gap:"10px"}}>
      <For each={tiers}>{([name,hours],i) =>
        <div style={{display:"grid","justify-items":"center",gap:"3px","font-size":"12px",opacity:i()>level() ? 0.55:1, color:i()===level()?"#bcabff":"inherit"}}>
          <img width="34" height="34" src={tv} alt="" style={{filter:streamArt(i()).filter}} />
          <b>{name}</b>{hours}h
        </div>}
      </For>
    </div>
  </section>;
}
