import { For, Show, createSignal } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { useQueryClient } from "@tanstack/solid-query";
import { useState } from "@revolt/state";
import { GangCoin } from "@revolt/app/interface/GangCoin";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { saveGradient, type ProfileDetails, type ProfileGradient } from "@revolt/common/lib/gangio";
import { RowButton } from "../../_layout/Rows";
import { ThemePicker } from "./ThemePicker";
import "./themeEditor.css";

export const themePresets: ProfileGradient[] = [
  ["#915cff","#ff78cd"], ["#427cff","#31eac1"], ["#ff6783","#6c194b"],
  ["#ffc057","#ff6077"], ["#55e193","#10644f"], ["#adc3eb","#16162e"],
];

export function ThemeEditor(props: {
  userId:string; balance:number; details?:ProfileDetails;
  draft?:ProfileGradient|null; change:(pair?:ProfileGradient|null)=>void;
  onPaid:(balance:number)=>void; buy:()=>void;
}) {
  const { t } = useLingui();
  const state = useState();
  const cache = useQueryClient();
  const [busy,setBusy] = createSignal(false);
  const [error,setError] = createSignal(false);
  const [saved,setSaved] = createSignal(false);
  const [confirmation,setConfirmation] = createSignal("");
  const [editing,setEditing] = createSignal<number>();
  const theme = () => props.details?.theme;
  const owned = () => theme()?.colors;
  const pair = () => props.draft ?? props.details?.gradient ?? owned() ?? themePresets[0];
  const selected = () => props.draft === undefined ? props.details?.gradient : props.draft;
  const changed = () => props.draft !== undefined && selected()?.join() !== props.details?.gradient?.join();
  const price = () => !selected() || selected()?.join() === owned()?.join() ? 0 : owned() ? 500 : 1000;
  const quote = () => JSON.stringify([selected(),theme()?.revision ?? 0,price()]);
  const confirming = () => confirmation() === quote();
  function choose(value?:ProfileGradient|null) {
    setSaved(false); setError(false); setConfirmation(""); props.change(value);
  }
  async function save() {
    if (!props.details || !changed() || busy()) return;
    setEditing(undefined);
    if (price() && !confirming()) { setConfirmation(quote()); return; }
    setBusy(true);
    setError(false);
    const queryKey = ["profile-details",props.userId,props.userId];
    try {
      const result = await saveGradient(state.auth.getSession()?.token,selected() ?? null,theme()?.revision ?? 0,price());
      await cache.cancelQueries({queryKey});
      cache.setQueriesData<ProfileDetails>({queryKey},old=>({...old,theme:result.theme,gradient:result.gradient}));
      props.onPaid(result.balance);
      props.change(undefined);
      setSaved(true);
    } catch {
      setError(true);
      void cache.invalidateQueries({queryKey});
    } finally { setBusy(false); setConfirmation(""); }
  }
  return <section class="theme-editor">
    <h3>{t`Profile themes`}</h3>
    <Show when={!owned()}><p>{t`Preview for free. Unlock includes your first theme.`}</p></Show>
    <div class="theme-prices">
      <Show when={!owned()}><span>{t`Unlock`} <GangCoin size={16}/> 1,000</span></Show>
      <span>{t`Change colors`} <GangCoin size={16}/> 500</span>
    </div>
    <fieldset disabled={busy() || !props.details}>
      <div class="theme-presets">
        <For each={themePresets}>{colors=>{
          const active=()=>selected()?.join()===colors.join();
          return <button type="button" aria-label={colors.join(" / ")} aria-pressed={active()}
            style={{background:"linear-gradient(145deg,"+colors.join()+")"}} onClick={()=>{setEditing(undefined); choose(colors);}}>
            <Show when={active()}><Symbol size={20}>check</Symbol></Show>
          </button>;
        }}</For>
      </div>
      <div class="theme-colors">
        <For each={[0,1]}>{index=>
          <button type="button" aria-expanded={editing()===index}
            onClick={()=>setEditing(editing()===index ? undefined : index)}>
            <span>{index ? t`Bottom color` : t`Top color`}</span>
            <span><i style={{background:pair()[index]}}/>{pair()[index].toUpperCase()}
              <Symbol size={18}>{editing()===index ? "expand_less" : "expand_more"}</Symbol>
            </span>
          </button>
        }</For>
      </div>
      <Show keyed when={editing() === 0 ? "top" : editing() === 1 ? "bottom" : undefined}>{stop=>
        <ThemePicker initial={pair()[stop==="top" ? 0 : 1]} label={stop==="top" ? t`Top color` : t`Bottom color`}
          close={()=>setEditing(undefined)} change={hex=>{
            const next:ProfileGradient=[...pair()];
            next[stop==="top" ? 0 : 1]=hex;
            choose(next);
          }}/>
      }</Show>
      <Show when={confirming()}>
        <p role="status">{t`Confirm purchase`} · {pair().join(" → ")} </p>
      </Show>
      <div class="theme-actions">
        <Show when={changed()} fallback={
          <Show when={props.details?.gradient || owned()}>
            <RowButton type="button" onClick={()=>{setEditing(undefined); choose(props.details?.gradient ? null : owned());}}>
              {props.details?.gradient ? t`Remove` : t`Restore theme`}
            </RowButton>
          </Show>
        }>
          <RowButton type="button" onClick={()=>{setEditing(undefined); choose(undefined);}}>{t`Cancel`}</RowButton>
          <Show when={price() <= props.balance} fallback={
            <RowButton type="button" data-kind="primary" onClick={props.buy}>{t`Buy Gang Coins`}</RowButton>
          }>
            <RowButton type="button" data-kind={confirming() ? "confirm" : "primary"} onClick={save}>
              {confirming() ? t`Confirm` : price() === 1000 ? t`Unlock` : t`Save`}
              <Show when={price() > 0}><GangCoin size={16}/>{price().toLocaleString()}</Show>
            </RowButton>
          </Show>
        </Show>
      </div>
    </fieldset>
    <Show when={error()}><p role="alert">{t`Could not save your theme. Check your balance and try again.`}</p></Show>
    <Show when={saved()}><p role="status">{t`Saved`}</p></Show>
  </section>;
}
