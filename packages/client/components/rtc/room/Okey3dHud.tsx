import { For, Show, onCleanup, createEffect, createMemo, createSignal } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { useClient } from "@revolt/client";
import { Avatar } from "@revolt/ui";
import type { OkeyTable3D, OkeyView } from "./games/okey3d";
import { arrange, targetFor, plan101, legalPlan, mayTake, rackPoints } from "./games/sets";
import { discardCorner, type OkeyTile, isOkeyTile, nextOkey } from "./okey";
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
  const opened = () => s().opened[me()];
  const [notice,setNotice]=createSignal<OkeyView["state"]["notice"]>();
  const announcement=createMemo(()=>s().notice,undefined,{equals:(a,b)=>a?.seat===b?.seat&&a?.value===b?.value&&a?.pairs===b?.pairs});
  createEffect(()=>{
    const n=announcement();
    setNotice(n);
    if(!n)return;
    const timer=setTimeout(()=>setNotice(undefined),3600);
    onCleanup(()=>clearTimeout(timer));
  });
  const required = () => mine()?s().required:undefined;
  const sets = createMemo(()=>plan101(props.view.hundred?hand():[],s().gosterge,false,required()));
  const pairPlan = createMemo(()=>plan101(props.view.hundred?hand():[],s().gosterge,true,required()));
  const pairs = () => pairPlan().groups.length;
  const takeAllowed = createMemo(()=>canDraw() && !!prev() && (!props.view.hundred || mayTake(hand(),prev()!,s().gosterge,opened(),s().sets)));
  const playable = createMemo(()=>new Set(
    props.view.hundred && playing()
      ? hand().filter(tile=>targetFor(s().sets,tile,s().gosterge)).map(tile=>tile.id)
      : []
  ));
  const toExtend=()=>{
    if(!canPlay()||!opened()||hand().length<2)return;
    const id=required()??picked();
    if(id!==undefined)return playable().has(id)?id:undefined;
    // Never spend a real okey without an explicit selection.
    return hand().find(tile=>playable().has(tile.id)&&!isOkeyTile(tile,nextOkey(s().gosterge)))?.id;
  };
  const status = () => {
    if(!s().started) return t`Waiting for players`;
    if(s().phase==="over")return s().winner===undefined?t`Draw!`:s().winner===me()?t`You won!`:props.name(s().players[s().winner!]!)+" · "+t`Winner`;
    if(!mine())return props.name(s().players[s().turn]!)+" · "+t`Playing`;
    if(required())return t`Use the tile from the left`;
    return canDraw()?t`Draw a tile`:t`Your turn`;
  };
  function discard(i:number){
    if(canPlay()&&!s().required&&i>=0){props.table.discardTile(i);pick(undefined)}
  }
  const [layout,setLayout] = createSignal<number[]>([]);
  let lastLayout:number[]|undefined;
  const slots = createMemo<number[]>((prior) => {
    const ids = new Set(hand().map(t=>t.id));
    const order=layout()===lastLayout && prior ? prior : layout();
    lastLayout=layout();
    const next = Array.from({length:30},(_,i)=>ids.has(order[i])?order[i]:0);
    if(!order.length){
      const split=Math.ceil(ids.size/2);
      [...ids].forEach((id,i)=>next[i<split?i:15+i-split]=id);
      return next;
    }
    for(const id of ids) if(!next.includes(id))next[next.indexOf(0)]=id;
    return next;
  });
  createEffect(()=>props.table.melds.setLayout(slots()));
  const tileAt = (slot:number) => hand().find(t=>t.id===slots()[slot]);
  const [drag,setDrag] = createSignal<{id:number;x:number;y:number}>();
  let origin:{id:number;x:number;y:number;pointer:number}|undefined;
  let rack!:HTMLDivElement;
  function arrangeRack(pairMode:boolean){
    props.table.sortHand(pairMode);
    const groups = arrange(hand(),s().gosterge,pairMode,props.view.hundred).groups;
    const ids = new Set(groups.flat().map(t=>t.id));
    const order:number[]=[];
    for(const group of groups){
      const offset=order.length%15;
      if(offset && offset+group.length>15)while(order.length%15)order.push(0);
      order.push(...group.map(t=>t.id));
      if(order.length%15)order.push(0);
    }
    order.push(...hand().filter(t=>!ids.has(t.id)).map(t=>t.id));
    setLayout(order.length<=30?order:hand().map(t=>t.id));
    pick(undefined);
  }
  function move(id:number,to:number){
    const order=slots().slice(),from=order.indexOf(id);
    if(from<0||to<0||to>=30)return;
    [order[from],order[to]]=[order[to],order[from]];
    setLayout(order);
    pick(undefined);
  }
  function tap(i:number){
    if(index()>=0 && picked()!==slots()[i])move(picked()!,i);
    else pick(picked()===slots()[i]?undefined:slots()[i]||undefined);
  }
  function begin(e:PointerEvent,i:number){
    if(e.button!==0||!e.isPrimary)return;
    e.stopPropagation();
    origin={id:slots()[i],x:e.clientX,y:e.clientY,pointer:e.pointerId};
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function track(e:PointerEvent){
    if(!origin?.id||origin.pointer!==e.pointerId)return;
    if(!drag()&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)<5)return;
    const box=rack.parentElement!.closest(".ok-game")!.getBoundingClientRect();
    setDrag({id:origin.id,x:e.clientX-box.left,y:e.clientY-box.top});
  }
  function end(e:PointerEvent,i:number){
    if(!origin||origin.pointer!==e.pointerId)return;
    const {id}=origin;
    origin=undefined;
    if(!drag())return tap(i);
    setDrag(undefined);
    const target=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-slot]");
    if(target&&rack.contains(target))return move(id,Number(target.dataset.slot));
    const rect=rack.getBoundingClientRect();
    if(e.clientY<rect.top-18 && canPlay())discard(hand().findIndex(tile=>tile.id===id));
    else pick(id);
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
    <Show when={playing()}>
      <div class="ok-stock">
        <span>{t`Stack`} <b>{s().left}</b></span>
        <span>{t`Rack`} <b>{hand().length}</b></span>
        <Show when={!props.view.hundred && s().shown===undefined && !s().drew?.[me()] && hand().some(tile=>tile.num===s().gosterge.num&&tile.colour===s().gosterge.colour)}>
          <button type="button" onClick={()=>props.table.showIndicator()}>{t`Show indicator`}</button>
        </Show>
        <Show when={s().shown!==undefined}><span>{props.name(s().players[s().shown!]!)} · {t`Indicator`}</span></Show>
        <Show when={props.view.hundred && !opened()}>
          <span>{t`To open`} <b>{Math.max(0,101-sets().points)}</b> / <b>{Math.max(0,5-pairs())} ×2</b></span>
        </Show>
        <Show when={props.view.hundred && opened()}>
          <span>{t`Hand points`} <b>{rackPoints(hand(),s().gosterge)}{opened()==="pairs"?" ×2":""}</b></span>
        </Show>
        <Show when={s().penalties?.[me()]}><span>+{s().penalties[me()]}</span></Show>
      </div>
    </Show>
    <Show when={s().phase==="over"&&s().scores}>
      <div class="ok-scores">
        <strong>{t`Round score`} / {t`Total score`}</strong>
        <For each={s().players}>{(id,i)=><Show when={id}>
          <div>{props.name(id!)} <b>{s().scores?.[i()]} / {s().totals[i()]}</b></div>
        </Show>}</For>
      </div>
    </Show>
    <Show when={!playing() && host()}>
      <button class="ok-start primary" onClick={()=>{pick(undefined);setLayout([]);props.table.startRound()}}>{s().started?t`New round`:t`Start round`}</button>
    </Show>
    <Show when={playing()}>
      <Show when={notice()}>{n=><div role="status" class="ok-notice">
        {props.name(s().players[n().seat]!)} · {t`Opened`} <b>{n().value} {n().pairs?t`pairs`:t`points`}</b>
      </div>}</Show>
      <div class="ok-piles">
        <For each={[0,1,2,3]}>{offset=>{
          const seat=()=> (me()+offset)%4;
          const pile=()=>s().discards[seat()];
          const top=()=>pile().at(-1);
          const take=()=>!!top()&&takeAllowed()&&prev()?.id===top()?.id;
          return <Show when={s().players[seat()]}>
            <button type="button" data-corner={discardCorner(s().players,seat(),me())} classList={{take:take()}} disabled={!take()} onClick={()=>props.table.drawFromDiscard()}>
              <span>{props.name(s().players[seat()]!)}<Show when={s().openings?.[seat()]}>{v=><small style={{display:"block",color:"#95ffdf"}}>{v()} {s().opened[seat()]==="pairs"?t`pairs`:t`points`}</small>}</Show></span>
              <Show when={top()} keyed fallback={<i>–</i>}>{v=><i style={{color:inks[v.colour]}}>{label(v)}</i>}</Show>
            </button>
          </Show>;
        }}</For>
      </div>
      <Show when={drag()}>{d=>
        <Show when={hand().find(tile=>tile.id===d().id)}>{v=>
          <div class="ok-float" style={{left:d().x+"px",top:d().y+"px",color:inks[v().colour]}}>{label(v())}</div>
        }</Show>
      }</Show>
      <Show when={drag() && canPlay() && !required()}><div class="ok-drop">{t`Discard tile`}</div></Show>
      <div class="ok-bottom">
        <div class="ok-tools">
          <button type="button" disabled={!canDraw()} class="primary" onClick={()=>props.table.drawFromDeck()}>{s().left?t`Draw tile`:t`End round`}</button>
          <button disabled={!takeAllowed()} onClick={()=>props.table.drawFromDiscard()}>{t`Take discard`} <Show when={prev()}>{tile=><b style={{color:inks[tile().colour]}}>{label(tile())}</b>}</Show></button>
          <Show when={props.view.hundred}>
            <button type="button" class="ok-extend" disabled={toExtend()===undefined}
              title={t`Select a marked tile after opening your hand. Keep one tile to discard.`}
              onClick={()=>{const id=toExtend();if(id!==undefined){props.table.extend(id);pick(undefined)}}}>
              {t`Add to meld`}
            </button>
          </Show>
          <button type="button" disabled={!canPlay()||!!required()||index()<0} class="primary" onClick={()=>discard(index())}>{t`Discard tile`}</button>
        </div>
        <div class="ok-layout">
          <Show when={props.view.hundred}>
            <div class="ok-tools">
              <Show when={opened()!=="pairs"}><button disabled={!canPlay()||!legalPlan(sets(),false,opened(),required())} onClick={()=>{pick(undefined);props.table.open(false)}}>{t`Open runs`} · {sets().points}{!opened()&&"/101"}</button></Show>
              <Show when={opened()!=="sets"}><button disabled={!canPlay()||!legalPlan(pairPlan(),true,opened(),required())} onClick={()=>{pick(undefined);props.table.open(true)}}>{t`Open pairs`} · {pairs()}{!opened()&&"/5"}</button></Show>
            </div>
          </Show>
          <div class="ok-rack" ref={rack}>
            <For each={Array.from({length:30},(_,i)=>i)}>{i=>{
              const tile=()=>tileAt(i);
              return <button data-slot={i} aria-pressed={!!tile() && picked()===tile()?.id}
                title={playable().has(slots()[i])?t`Playable tile`:undefined}
                classList={{required:required()===slots()[i],playable:playable().has(slots()[i]),empty:!tile(),moving:!!drag() && drag()?.id===tile()?.id,wild:!!tile()&&isOkeyTile(tile()!,nextOkey(s().gosterge))}}
                style={{color:tile()?inks[tile()!.colour]:undefined}}
                onPointerDown={e=>begin(e,i)} onPointerMove={track}
                onPointerCancel={()=>{origin=undefined;setDrag(undefined)}}
                onPointerUp={e=>end(e,i)}
                onClick={e=>{if(e.detail===0)tap(i)}}>
                <Show when={tile()} keyed>{v=><span>{label(v)}</span>}</Show>
              </button>;
            }}</For>
          </div>
          <div class="ok-tools">
            <button onClick={()=>{arrangeRack(false)}}>{t`Auto arrange`}</button>
            <button onClick={()=>{arrangeRack(true)}}>{t`Sort pairs`}</button>
          </div>
        </div>
      </div>
    </Show>
  </div>;
}
