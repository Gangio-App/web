import { For, Show, createMemo, createSignal } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { useClient } from "@revolt/client";
import { Avatar } from "@revolt/ui";
import type { OkeyTable3D, OkeyView } from "./games/okey3d";
import { arrange } from "./games/sets";
import { type OkeyTile, isOkeyTile, nextOkey } from "./okey";
import "./okeyHud.css";

const inks = {red:"#cb2146",blue:"#1265c6",black:"#282037",yellow:"#bd6000"};
const label = (t:OkeyTile) => t.joker ? "★" : t.num;

export function Okey3dHud(props:{view:OkeyView;table:OkeyTable3D;name:(id:string)=>string;onLeave:()=>void}) {
  const { t } = useLingui();
  const client = useClient();
  const s = () => props.view.state;
  const hand = () => props.view.hand;
  const me = () => props.view.me!;
  const mine = () => s().turn === me();
  const host = () => s().players.findIndex(Boolean) === me();
  const playing = () => s().started && s().phase !== "over";
  const canPlay = () => playing() && mine() && s().phase === "discard";
  const canDraw = () => playing() && mine() && s().phase === "draw";
  const [picked,pick] = createSignal<number>();
  const index = () => hand().findIndex(tile => tile.id === picked());
  const prev = () => {
    for(let d=1;d<4;d++){
      const i=(me()+4-d)%4;
      if(s().players[i])return s().discards[i].at(-1);
    }
  };
  const sets = createMemo(()=>arrange(hand(),s().gosterge,false,true,true));
  const pairs = createMemo(()=>arrange(hand(),s().gosterge,true,true,true).groups.length);
  const opened = () => s().opened[me()];
  const status = () => {
    if(!s().started) return t`Waiting for players`;
    if(s().phase==="over")return s().winner===undefined?t`Draw!`:s().winner===me()?t`You won!`:props.name(s().players[s().winner!]!)+" · "+t`Winner`;
    if(!mine())return props.name(s().players[s().turn]!)+" · "+t`Playing`;
    return canDraw()?t`Draw a tile`:t`Your turn`;
  };
  function discard(i:number){
    if(canPlay()&&i>=0){props.table.discardTile(i);pick(undefined)}
  }
  let drag:{i:number;x:number;y:number}|undefined;
  function select(i:number){
    if(index()<0)pick(hand()[i].id);
    else { if(i!==index())props.table.swapTiles(index(),i);pick(undefined) }
  }
  return <div class="ok-game" data-room-overlay="">
    <div class="ok-top">
      <button onClick={props.onLeave}>{t`Leave table`}</button>
      <div class="ok-turn">
        <For each={s().players}>{(id,i)=><Show when={id}>
          <span classList={{active:playing()&&s().turn===i()}} title={props.name(id!)}>
            <Avatar size={27} src={client().users.get(id!)?.avatarURL} fallback={props.name(id!)} />
          </span>
        </Show>}</For>
        <div>{status()}<small>{props.view.hundred?"101 Okey":"Okey"} · {s().players.filter(Boolean).length}/4</small></div>
      </div>
      <Show when={playing()}><div class="ok-count">{t`Indicator`} <b style={{color:inks[s().gosterge.colour]}}>{label(s().gosterge)}</b></div></Show>
    </div>
    <Show when={!playing() && host()}>
      <button class="ok-start primary" onClick={()=>{pick(undefined);props.table.startRound()}}>{s().started?t`New round`:t`Start round`}</button>
    </Show>
    <Show when={playing()}>
      <div class="ok-bottom">
        <div class="ok-tools">
          <button disabled={!canDraw()} class="primary" onClick={()=>props.table.drawFromDeck()}>{t`Draw tile`} · {s().left}</button>
          <button disabled={!canDraw()||!prev()} onClick={()=>props.table.drawFromDiscard()}>{t`Take discard`} <Show when={prev()}>{tile=><b style={{color:inks[tile().colour]}}>{label(tile())}</b>}</Show></button>
          <button disabled={!canPlay()||index()<0} class="primary" onClick={()=>discard(index())}>{t`Discard`}</button>
        </div>
        <div class="ok-layout">
          <Show when={props.view.hundred}>
            <div class="ok-tools">
              <button disabled={!canPlay()||opened()==="pairs"||!sets().groups.length||(!opened()&&sets().points<101)} onClick={()=>{pick(undefined);props.table.open(false)}}>{t`Open runs`} · {sets().points}{!opened()&&"/101"}</button>
              <button disabled={!canPlay()||pairs()<(opened()?1:5)} onClick={()=>{pick(undefined);props.table.open(true)}}>{t`Open pairs`} · {pairs()}{!opened()&&"/5"}</button>
            </div>
          </Show>
          <div class="ok-rack">
            <For each={hand()}>{(tile,i)=>
              <button data-slot={i()} aria-pressed={picked()===tile.id} classList={{wild:isOkeyTile(tile,nextOkey(s().gosterge))}}
                style={{color:inks[tile.colour]}}
                onPointerDown={e=>{drag={i:i(),x:e.clientX,y:e.clientY}; e.currentTarget.setPointerCapture(e.pointerId)}}
                onPointerCancel={()=>drag=undefined}
                onPointerUp={e=>{
                  const d=drag;drag=undefined;if(!d)return;
                  if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return select(d.i);
                  const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-slot]");
                  if(dest){props.table.swapTiles(d.i,Number(dest.dataset.slot));pick(undefined)}
                  else if(e.clientY<e.currentTarget.closest(".ok-rack")!.getBoundingClientRect().top-28)discard(d.i);
                }}
                onClick={e=>{if(e.detail===0)select(i())}}>{label(tile)}</button>
            }</For>
          </div>
          <div class="ok-tools">
            <button onClick={()=>{props.table.sortHand();pick(undefined)}}>{t`Auto arrange`}</button>
            <button onClick={()=>{props.table.sortHand(true);pick(undefined)}}>{t`Sort pairs`}</button>
          </div>
        </div>
      </div>
    </Show>
  </div>;
}
