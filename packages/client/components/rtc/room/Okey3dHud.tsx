import { For, Show, onCleanup, createEffect, createMemo, createSignal } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";


import type { OkeyTable3D, OkeyView } from "./games/okey3d";
import { arrange, targetFor, plan101, legalPlan, mayTake, rackPoints } from "./games/sets";
import { discardCorner, type OkeyTile, isOkeyTile, nextOkey } from "./okey";
import {tileAudio} from "./games/tileAudio";
import "./okeyHud.css";

const inks = {red:"#cb2146",blue:"#1265c6",black:"#282037",yellow:"#bd6000"};
const label = (t:OkeyTile) => t.joker ? "★" : t.num;

export function Okey3dHud(props:{view:OkeyView;table:OkeyTable3D;name:(id:string)=>string;onLeave:()=>void}) {
  const { t } = useLingui();
  const icon=(i:number)=><i aria-hidden="true" class="ok-art" style={{"background-position":(i%4*100/3)+"% "+Math.floor(i/4)*50+"%"}} />;
  const tier=(v:number)=>v>=140?3:v>=130?2:v>=120?1:0;
  const burst=(level:number)=><div class="ok-burst" aria-hidden="true"><For each={Array.from({length:level*4+3},(_,i)=>i)}>{i=><span style={{rotate:i*360/(level*4+3)+"deg"}}>{icon(i%3===0&&level>1?9:8)}</span>}</For></div>;
  let overlay!:HTMLDivElement;
  let rightTarget!:HTMLButtonElement;
  let stackTarget!:HTMLButtonElement,leftTarget!:HTMLButtonElement;
  createEffect(()=>{
    const melds=props.table.melds;
    melds.onProject=(stack,left,right)=>{
      if(!overlay)return;
      const height=overlay.parentElement?.clientHeight??overlay.clientHeight;
      [stack,left,right].forEach((v,i)=>{
        const el=[stackTarget,leftTarget,rightTarget][i];
        if(!el)return;
        el.style.left=((v.x+1)*50).toFixed(2)+"%";
        el.style.top=((1-v.y)*height/2).toFixed(1)+"px";
      });
    };
    onCleanup(()=>{melds.onProject=undefined});
  });
  const s = () => props.view.state;
  const hand = () => props.view.hand;
  const me = () => props.view.me!;
  const mine = () => s().turn === me();
  const host = () => s().players.findIndex(Boolean) === me();
  const playing = () => s().started && s().phase !== "over";
  const canPlay = () => playing() && mine() && s().phase === "discard";
  const canDraw = () => playing() && mine() && s().phase === "draw";
  const fx=tileAudio();
  const [muted,mute]=createSignal(localStorage.getItem("okey-mute")==="1");
  const hit=(kind:"slide"|"land"|"open")=>{if(!muted())fx.hit(kind)};
  const [tip,showTip]=createSignal<{text:string;el:HTMLElement;x:number;y:number}>();
  let tipTimer:number;
  function clearTip(){clearTimeout(tipTimer);showTip(undefined)}
  function tooltip(e:Event){
    const el=(e.target as HTMLElement)?.closest<HTMLElement>("[data-tip]");
    if(!el||!el.dataset.tip||tip()?.el===el)return;
    clearTip();
    tipTimer=window.setTimeout(()=>{
      if(!el.isConnected||drag()||incoming())return;
      const r=el.getBoundingClientRect(),box=overlay.getBoundingClientRect();
      if(!el.dataset.tip)return;
      showTip({text:el.dataset.tip,el,x:Math.max(108,Math.min(box.width-108,r.left+r.width/2-box.left)),y:r.top-box.top<70?r.bottom-box.top+12:r.top-box.top-10});
    },320)
  }
  onCleanup(()=>{clearTip();fx.dispose()});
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
    setNotice(n);if(n)hit("open");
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
    if(canPlay()&&!s().required&&i>=0){hit("land");props.table.discardTile(i);pick(undefined)}
  }
  const [incoming,setIncoming]=createSignal<{left:boolean;x:number;y:number}>();
  let destination:number|undefined;
  const [reveal,revealTile]=createSignal<number>();
  let revealTimer:number;
  let previousIds=new Set<number>();
  createEffect(()=>{
    const next=hand().map(tile=>tile.id);
    const added=next.find(id=>!previousIds.has(id));
    if(added && previousIds.size && next.length===previousIds.size+1){
      revealTile(required()?undefined:added);clearTimeout(revealTimer);
      revealTimer=window.setTimeout(()=>{revealTile(undefined);hit("land")},420);
    }
    previousIds=new Set(next);
  });
  onCleanup(()=>clearTimeout(revealTimer));
  const source=(left:boolean)=>({
    onPointerDown(e:PointerEvent){
      if(!e.isPrimary||e.button!==0)return;
      if(!muted())fx.unlock();clearTip();e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      const rect=overlay.getBoundingClientRect();
      setIncoming({left,x:e.clientX-rect.left,y:e.clientY-rect.top});
    },
    onPointerMove(e:PointerEvent){
      if(!incoming())return;
      const rect=overlay.getBoundingClientRect();
      const slot=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-slot]");
      hoverAt(slot?Number(slot.dataset.slot):-1);
      setIncoming({left,x:e.clientX-rect.left,y:e.clientY-rect.top});
    },
    onPointerCancel(){hoverAt(-1);setIncoming(undefined)},
    onPointerUp(e:PointerEvent){
      if(!incoming())return;
      hoverAt(-1);setIncoming(undefined);
      const el=document.elementFromPoint(e.clientX,e.clientY);
      const slot=el?.closest<HTMLElement>("[data-slot]");
      if(!slot && !rack.contains(el) && !(e.currentTarget as HTMLElement).contains(el))return;
      if(left?!takeAllowed():!canDraw()||!s().left)return;
      destination=slot&&rack.contains(slot)?Number(slot.dataset.slot):undefined;
      if(destination!==undefined)settle(destination);
      if(left)props.table.drawFromDiscard();else props.table.drawFromDeck();
    },
    onClick(e:MouseEvent){if(e.detail===0)left?props.table.drawFromDiscard():props.table.drawFromDeck()}
  });
  const [layout,setLayout] = createSignal<number[]>([]);
  let lastLayout:number[]|undefined;
  const slots = createMemo<number[]>((prior) => {
    const ids = new Set(hand().map(t=>t.id));
    const order=layout()===lastLayout && prior ? prior : layout();
    lastLayout=layout();
    const next = Array.from({length:30},(_,i)=>ids.has(order[i])?order[i]:0);
    if(!order.length||(!next.some(Boolean)&&ids.size>=14)){
      const split=Math.ceil(ids.size/2);
      [...ids].forEach((id,i)=>next[i<split?i:15+i-split]=id);
      return next;
    }
    for(const id of ids) if(!next.includes(id)){
      const empty=next.indexOf(0);
      if(destination!==undefined&&next[destination]){
        next.splice(empty,1);
        next.splice(destination,0,id);
      }else next[destination??empty]=id;
      destination=undefined;
    }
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
  const [hover,hoverAt]=createSignal(-1);
  const [landed,land]=createSignal(-1);
  let bounce:number;
  function settle(i:number){
    hit("slide");land(i);clearTimeout(bounce);
    bounce=window.setTimeout(()=>land(-1),330);
  }
  onCleanup(()=>clearTimeout(bounce));
  const preview=createMemo(()=>{
    const from=slots().indexOf(drag()?.id??-1),to=hover();
    return slots().map((_,i)=>from<0||to<0||!slots()[to]?0:from<i&&i<=to?-1:to<=i&&i<from?1:0);
  });
  function move(id:number,to:number){
    const order=slots().slice(),from=order.indexOf(id);
    if(from<0||to<0||to>=30)return;
    if(!order[to]){order[from]=0;order[to]=id}
    else {order.splice(from,1);order.splice(to,0,id)}
    settle(to);
    setLayout(order);
    pick(undefined);
  }
  function tap(i:number){
    if(!slots()[i]&&index()<0)return;
    if(index()>=0 && picked()!==slots()[i])move(picked()!,i);
    else pick(picked()===slots()[i]?undefined:slots()[i]||undefined);
  }
  function begin(e:PointerEvent,i:number){
    if(e.button!==0||!e.isPrimary)return;
    if(!muted())fx.unlock();clearTip();e.stopPropagation();
    origin={id:slots()[i],x:e.clientX,y:e.clientY,pointer:e.pointerId};
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function track(e:PointerEvent){
    if(!origin?.id||origin.pointer!==e.pointerId)return;
    if(!drag()&&Math.hypot(e.clientX-origin.x,e.clientY-origin.y)<5)return;
    const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>("[data-slot]");
    hoverAt(hit?Number(hit.dataset.slot):-1);
    const box=rack.parentElement!.closest(".ok-game")!.getBoundingClientRect();
    setDrag({id:origin.id,x:e.clientX-box.left,y:e.clientY-box.top});
  }
  function end(e:PointerEvent,i:number){
    if(!origin||origin.pointer!==e.pointerId)return;
    const {id}=origin;
    origin=undefined;
    if(!drag())return tap(i);
    hoverAt(-1);setDrag(undefined);
    const hitElement=document.elementFromPoint(e.clientX,e.clientY);
    const pile=hitElement?.closest<HTMLElement>("[data-corner]");
    if(pile&&pile.dataset.corner!=="0"){pick(id);return}
    const target=hitElement?.closest<HTMLElement>("[data-slot]");
    if(target&&rack.contains(target))return move(id,Number(target.dataset.slot));
    const rect=rack.getBoundingClientRect();
    if(e.clientY<rect.top-18 && canPlay())discard(hand().findIndex(tile=>tile.id===id));
    else pick(id);
  }
  return <div ref={overlay} class="ok-game" data-room-overlay="" onPointerOver={e=>{if(!e.buttons)tooltip(e)}} onPointerOut={clearTip} onFocusIn={tooltip} onFocusOut={clearTip} onPointerDown={()=>{clearTip();if(!muted())fx.unlock()}}>
    <Show when={tip()}>{v=><div role="tooltip" class="ok-tip" style={{left:v().x+"px",top:v().y+"px",translate:v().y<115?"-50% 0":"-50% -100%"}}>{v().text}</div>}</Show>
    <div class="ok-top">
      <div class="ok-left"><button onClick={props.onLeave}>{t`Leave table`}</button>
      <button aria-pressed={!muted()} data-tip={t`Tile sounds`} aria-label={t`Tile sounds`} onClick={()=>{mute(!muted());localStorage.setItem("okey-mute",muted()?"1":"0");if(!muted()){fx.unlock();hit("slide")}}}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M2 9v6h4l6 5V4L6 9z"/><path stroke="currentColor" fill="none" stroke-width="2" d={muted()?"M16 9l6 6m0-6-6 6":"M15 8q4 4 0 8m3-11q7 7 0 14"}/></svg>
      </button></div>
      <div class="ok-turn">
        {icon(4+s().turn)}<div>{status()}<small>{props.view.hundred?"101 Okey":"Okey"} · {s().players.filter(Boolean).length}/4</small></div>
      </div>
      <Show when={playing()}><div class="ok-count" tabindex="0" data-tip={t`Indicator`+" · Okey "+nextOkey(s().gosterge).num}>{t`Indicator`} <b style={{color:inks[s().gosterge.colour]}}>{label(s().gosterge)}</b></div></Show>
    </div>

    <Show when={s().phase==="over"&&s().scores}>
      <div class="ok-scores">
        <Show when={s().fromHand}><div class="ok-victory">{burst(4)}{icon(9)}{props.name(s().players[s().winner!]!)} · {t`Won from hand`}</div></Show>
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
      <Show when={notice()} keyed>{n=><div role="status" class="ok-notice" data-level={tier(n.value)}>
        {burst(tier(n.value))}{icon(n.pairs?10:tier(n.value)>=2?9:8)}
        <div><strong>{props.name(s().players[n.seat]!)}</strong>
        <span>{n.value} {n.pairs?t`pairs`:t`points`} · {t`Opened`}</span></div>
      </div>}</Show>
      <button ref={stackTarget} class="ok-hit stack" data-tip={t`Stack`+" · "+s().left} aria-label={t`Draw tile`} disabled={!canDraw()||!s().left} {...source(false)}/>
      <button ref={leftTarget} class="ok-hit left" data-corner="3" data-tip={t`Take discard`} aria-label={t`Take discard`} disabled={!takeAllowed()} {...source(true)}/>
      <button ref={rightTarget} class="ok-hit right" data-corner="0" data-tip={t`Discard tile`} aria-label={t`Discard tile`} disabled={!canPlay()||!!required()||index()<0} onClick={()=>discard(index())}/>
      <Show when={incoming()}>{v=><div class="ok-float" classList={{back:!v().left}} style={{left:v().x+"px",top:v().y+"px",color:v().left&&prev()?inks[prev()!.colour]:undefined}}>{v().left&&prev()?label(prev()!):""}</div>}</Show>
      <div class="ok-piles" classList={{dropping:!!drag()&&canPlay()&&!required()}}>
        <For each={[0,1,2,3]}>{offset=>{
          const seat=()=> (me()+offset)%4;
          const pile=()=>s().discards[seat()];
          const top=()=>pile().at(-1);
          const corner=()=>discardCorner(s().players,seat(),me());
          const send=()=>corner()===0&&canPlay()&&!required()&&(!!drag()||index()>=0);
          const take=()=>!!top()&&takeAllowed()&&prev()?.id===top()?.id;
          return <Show when={s().players[seat()]}>
            <button type="button" data-corner={corner()} data-tip={corner()===0?t`Drop your discard here`:corner()===3?(take()?t`Drag to your rack`:t`Take discard`):props.name(s().players[seat()]!)} classList={{take:take(),turn:s().turn===seat()}} disabled={!take()&&!send()} {...(offset===0?{onClick:()=>discard(index())}:source(true))}>
              {icon(4+seat())}<span>{props.name(s().players[seat()]!)}<Show when={s().openings?.[seat()]}>{v=><small style={{display:"block",color:"#7042ca"}}>{v()} {s().opened[seat()]==="pairs"?t`pairs`:t`points`}</small>}</Show></span>
              <Show when={top()} keyed fallback={<i>–</i>}>{v=><i classList={{number:!!v.num}} aria-label={String(label(v))} style={{"background-position":((v.num-1)*100/12)+"% "+(["red","blue","black","yellow"].indexOf(v.colour)*100/3)+"%"}}>{label(v)}</i>}</Show>
              <Show when={corner()===0||corner()===3}><svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8h12m-5-5 5 5-5 5"/></svg></Show>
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
          <button type="button" disabled={!canDraw()} data-tip={t`Stack`+" · "+s().left+" · "+t`Drag to your rack`} class="primary" onClick={()=>props.table.drawFromDeck()}>{icon(0)}{s().left?t`Draw tile`:t`End round`}</button>
          <button data-tip={props.view.hundred?t`Use the tile from the left`:t`Take discard`} disabled={!takeAllowed()} onClick={()=>props.table.drawFromDiscard()}>{icon(1)}{t`Take discard`} <Show when={prev()}>{tile=><b style={{color:inks[tile().colour]}}>{label(tile())}</b>}</Show></button>
          <Show when={props.view.hundred}>
            <button type="button" class="ok-extend" disabled={toExtend()===undefined}
              data-tip={t`Select a marked tile after opening your hand. Keep one tile to discard.`}
              onClick={()=>{const id=toExtend();if(id!==undefined){props.table.extend(id);pick(undefined)}}}>
              {icon(2)}{t`Add to meld`}
            </button>
          </Show>
          <button type="button" disabled={!canPlay()||!!required()||index()<0} class="primary" data-tip={t`Select a tile or drag it to the table`} onClick={()=>discard(index())}>{icon(3)}{t`Discard tile`}</button>
        </div>
        <div class="ok-layout">
          <Show when={props.view.hundred}>
            <div class="ok-tools">
              <Show when={opened()!=="pairs"}><button data-tip={t`Open runs`+" · "+sets().points+" / 101"} disabled={!canPlay()||!legalPlan(sets(),false,opened(),required())} onClick={()=>{pick(undefined);props.table.open(false)}}>{icon(11)}{t`Open runs`} · {sets().points}{!opened()&&"/101"}</button></Show>
              <Show when={opened()!=="sets"}><button data-tip={t`Open pairs`+" · "+pairs()+" / 5"} disabled={!canPlay()||!legalPlan(pairPlan(),true,opened(),required())} onClick={()=>{pick(undefined);props.table.open(true)}}>{icon(10)}{t`Open pairs`} · {pairs()}{!opened()&&"/5"}</button></Show>
            </div>
          </Show>
<div class="ok-board"><div class="ok-stock">
        <Show when={!props.view.hundred && s().shown===undefined && !s().drew?.[me()] && hand().some(tile=>tile.num===s().gosterge.num&&tile.colour===s().gosterge.colour)}>
          <button type="button" onClick={()=>props.table.showIndicator()}>{t`Show indicator`}</button>
        </Show>
        <Show when={s().shown!==undefined}><span>{props.name(s().players[s().shown!]!)} · {t`Indicator`}</span></Show>
        <Show when={props.view.hundred}>
          <div class="ok-points" tabindex="0" data-tip={t`Hand points`+" · "+rackPoints(hand(),s().gosterge)+"   "+t`Rack`+" · "+hand().length+"   "+t`Stack`+" · "+s().left}>
            {icon(4+me())}<strong><For each={String(rackPoints(hand(),s().gosterge)).split("")}>{n=><b>{n}</b>}</For></strong>
            <Show when={opened()==="pairs"}>×2</Show>
          </div>
        </Show>
        <Show when={s().penalties?.[me()]}><span>+{s().penalties[me()]}</span></Show>
</div><div class="ok-rack" ref={rack}>
            <For each={Array.from({length:30},(_,i)=>i)}>{i=>{
              const tile=()=>tileAt(i);
              return <button data-slot={i} aria-pressed={!!tile() && picked()===tile()?.id}
                data-tip={tile()?(playable().has(slots()[i])?t`Playable tile`:t`Rack`+" · "+hand().length):undefined}
                classList={{reveal:reveal()===slots()[i],gap:hover()===i,landed:landed()===i,required:required()===slots()[i],playable:playable().has(slots()[i]),empty:!tile(),moving:!!drag() && drag()?.id===tile()?.id,wild:!!tile()&&isOkeyTile(tile()!,nextOkey(s().gosterge))}}
                style={{color:tile()?inks[tile()!.colour]:undefined}}
                onPointerDown={e=>begin(e,i)} onPointerMove={track}
                onPointerCancel={()=>{origin=undefined;hoverAt(-1);setDrag(undefined)}}
                onPointerUp={e=>end(e,i)}
                onClick={e=>{if(e.detail===0)tap(i)}}>
                <Show when={tile()} keyed>{v=><span classList={{number:!!v.num}} style={{"background-position":((v.num-1)*100/12)+"% "+(["red","blue","black","yellow"].indexOf(v.colour)*100/3)+"%",translate:preview()[i]*100+"% 0"}}>{label(v)}</span>}</Show>
              </button>;
            }}</For>
          </div></div>
          <div class="ok-tools">
            <button data-tip={t`Auto arrange`} onClick={()=>{arrangeRack(false)}}>{icon(11)}{t`Auto arrange`}</button>
            <button data-tip={t`Sort pairs`} onClick={()=>{arrangeRack(true)}}>{icon(10)}{t`Sort pairs`}</button>
          </div>
        </div>
      </div>
    </Show>
  </div>;
}
