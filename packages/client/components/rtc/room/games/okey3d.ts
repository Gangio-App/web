import {Group} from "three";
import {type OkeyTile,makeDeck,nextOkey,isOkeyTile} from "../okey";
import {type Meld,Melds} from "./melds";
import {arrange,targetFor,mayTake,legalPlan,plan101,rackPoints} from "./sets";

export interface Board {
  openings?:number[];
  notice?:{seat:number;value:number;pairs:boolean};
  required?:number;
  penalties:number[];
  scores?:number[];
  totals:number[];
  starter?:number;
  shown?:number;
  drew?:boolean[];
  firstOut?:boolean;
  fromHand?:boolean;
  justOpened?:number;
  counts?:number[];
  players:(string|null)[];
  started:boolean;
  turn:number;
  phase:"draw"|"discard"|"over";
  winner?:number;
  gosterge:OkeyTile;
  left:number;
  discards:OkeyTile[][];
  sets:Meld[];
  opened:("pairs"|"sets"|null)[];
}
type Request={t:"join"|"leave"|"start"|"show"|"draw"|"take"|"pairs"|"sets"}|{t:"discard"|"extend";id:number};
export type OkeyPacket={table?:number}&(Request|{t:"state";board:Board;hand:OkeyTile[]});
export interface OkeyView {state:Board;hand:OkeyTile[];me?:number;hundred:boolean}
const four=()=>Array.from({length:4},()=>[] as OkeyTile[]);
function lobby(players:(string|null)[]=[null,null,null,null]):Board{
  return {penalties:[0,0,0,0],totals:[0,0,0,0],players,started:false,turn:0,phase:"draw",left:0,gosterge:{id:1,colour:"red",num:1},discards:four(),sets:[],opened:[null,null,null,null]};
}
export class OkeyTable3D {
  readonly group=new Group();
  readonly melds=new Melds();
  private state=lobby();
  private deck:OkeyTile[]=[];
  private hands=four();
  private mine:OkeyTile[]=[];
  constructor(readonly at:{x:number;y:number;z:number},readonly selfId:string,
    private events:{send(m:OkeyPacket,to?:string[]):void;changed(v:OkeyView):void},readonly hundred:boolean){
    this.group.position.set(at.x,at.y,at.z);
    this.group.add(this.melds.group);
    void this.melds.init().then(()=>this.paint());
  }
  hasPlayer(id:string){return this.state.players.includes(id)}
  chair(id:string){
    const i=this.state.players.indexOf(id);
    if(i<0)return;
    const a=i*Math.PI/2;
    return {id:"okey"+i,x:this.at.x+1.18*Math.sin(a),z:this.at.z+1.18*Math.cos(a),yaw:a+Math.PI+.42*Math.sin(a-(this.me??i)*Math.PI/2),y:.43};
  }
  get me(){const i=this.state.players.indexOf(this.selfId);return i<0?undefined:i}
  get playing(){return this.me!==undefined}
  private get host(){return this.state.players.find(Boolean)}
  private emit(){
    this.events.changed({state:{...this.state},me:this.me,hand:this.mine.slice(),hundred:this.hundred});
  }
  private paint(){
    this.melds.board(this.state,this.hundred,this.me,this.mine);
    this.melds.set(this.state.sets);
    this.emit();
  }
  private accept(hand:OkeyTile[]){
    const order=this.mine.map(t=>t.id);
    const rank=(t:OkeyTile)=>order.includes(t.id)?order.indexOf(t.id):99;
    this.mine=hand.map(t=>this.mine.find(old=>old.id===t.id)??t).sort((a,b)=>rank(a)-rank(b));
    this.paint();
  }
  // The host deals. Only public board state and each player's own hand go over LiveKit.
  private publish(){
    this.state.left=this.deck.length;
    this.state.counts=this.hands.map(h=>h.length);
    this.events.send({t:"state",board:this.state,hand:[]});
    this.state.players.forEach((id,i)=>{
      if(id&&id!==this.selfId)this.events.send({t:"state",board:this.state,hand:this.hands[i]},[id]);
    });
    this.accept(this.me===undefined?[]:this.hands[this.me]);
  }
  hello(id:string){
    if(this.host===this.selfId)this.events.send({t:"state",board:this.state,hand:this.hands[this.state.players.indexOf(id)]??[]},[id]);
  }
  private request(m:Request){
    if(this.host&&this.host!==this.selfId)this.events.send(m,[this.host]);
    else this.act(this.selfId,m);
  }
  join(){if(!this.playing)this.request({t:"join"})}
  leave(){
    if(!this.playing)return;
    if(this.selfId===this.host){this.events.send({t:"leave"});this.drop(this.selfId)}
    else {this.request({t:"leave"});this.drop(this.selfId)}
  }
  showIndicator(){this.request({t:"show"})}
  startRound(){this.request({t:"start"})}
  drawFromDeck(){this.request({t:"draw"})}
  drawFromDiscard(){this.request({t:"take"})}
  discardTile(i:number){if(this.mine[i])this.request({t:"discard",id:this.mine[i].id})}
  extend(id:number){this.request({t:"extend",id})}
  open(pairs:boolean){this.request({t:pairs?"pairs":"sets"})}
  swapTiles(i:number,j:number){
    if(!this.mine[i]||!this.mine[j])return;
    [this.mine[i],this.mine[j]]=[this.mine[j],this.mine[i]];this.emit();
  }
  sortHand(pairs=false){
    const sorted=arrange(this.mine,this.state.gosterge,pairs,this.hundred).groups.flat();
    this.mine=[...sorted,...this.mine.filter(t=>!sorted.includes(t)).sort((a,b)=>a.colour.localeCompare(b.colour)||a.num-b.num)];
    this.emit();
  }
  private finish(last?:OkeyTile){
    const s=this.state,w=s.winner,wild=nextOkey(s.gosterge);
    s.phase="over";
    if(!this.hundred){
      const cost=w===undefined?0:last&&isOkeyTile(last,wild)||arrange(this.hands[w],s.gosterge,true,false).groups.length===7?4:2;
      s.scores=s.players.map((id,i)=>id?(i===w?0:-cost)-(s.shown!==undefined&&i!==s.shown?1:0):0);
      s.totals=s.totals.map((v,i)=>v+s.scores![i]);
      return;
    }
    const solo=!!s.firstOut;
    const factor=(last&&isOkeyTile(last,wild)?2:1)*(solo||w!==undefined&&s.opened[w]==="pairs"?2:1);
    s.scores=this.hands.map((hand,i)=>{
      if(!s.players[i])return 0;
      const jokers=hand.filter(t=>isOkeyTile(t,wild)).length;
      let points=101*jokers;
      if(w!==undefined){
        if(i===w)points=-101*factor;
        else if(!s.opened[i])points=202*(solo?factor:Math.min(2,factor));
        else points=rackPoints(hand,s.gosterge)*factor*(s.opened[i]==="pairs"?2:1);
      }
      return points+s.penalties[i];
    });
    s.totals=s.totals.map((v,i)=>v+s.scores![i]);
  }
  private act(from:string,m:Request){
    const s=this.state,i=s.players.indexOf(from);
    if(m.t==="join"){
      const seat=s.players.indexOf(null);
      if(i!==-1||seat<0||s.started&&s.phase!=="over")return;
      s.players[seat]=from;this.publish();return;
    }
    if(i<0)return;
    if(m.t==="leave"){this.drop(from);return}
    if(m.t==="start"){
      if(from!==this.host||s.started&&s.phase!=="over")return;
      this.state=lobby(s.players.slice());
      this.state.totals=!this.hundred&&(!s.started||s.totals.some((v,i)=>s.players[i]&&v<=0))?[20,20,20,20]:s.totals.slice();
      this.state.drew=[false,false,false,false];
      let starter=s.starter??i;
      if(s.winner!==undefined)do{starter=(starter+1)%4}while(!s.players[starter]);
      this.state.starter=starter;
      const deck=makeDeck();
      this.state.gosterge=deck.splice(deck.findIndex(t=>!t.joker),1)[0];
      this.hands=four();
      for(let j=0;j<4;j++)if(s.players[j])this.hands[j]=deck.splice(0,(this.hundred?21:14)+Number(starter===j));
      this.deck=deck;this.state.started=true;this.state.turn=starter;this.state.phase="discard";this.publish();return;
    }
    if(m.t==="show"&&!this.hundred&&s.started&&s.phase!=="over"&&i>=0&&s.shown===undefined&&!s.drew?.[i]&&this.hands[i].some(t=>t.num===s.gosterge.num&&t.colour===s.gosterge.colour)){
      s.shown=i;this.publish();return;
    }
    if(!s.started||i!==s.turn||s.phase==="over")return;
    const hand=this.hands[i];
    const next=(d:number)=>{let j=i;do{j=(j+d+4)%4}while(!s.players[j]);return j};
    if(s.phase==="draw"){
      if(m.t!=="take"&&m.t!=="draw")return;
      if(m.t==="take" && next(-1)===i)return;
      if(m.t==="draw"&&!this.deck.length){this.finish();this.publish();return}
      if(this.hundred&&m.t==="take"){
        const top=s.discards[next(-1)].at(-1);
        if(!top||!mayTake(hand,top,s.gosterge,s.opened[i],s.sets))return;
        s.required=top.id;
      }
      const t=(m.t==="take"?s.discards[next(-1)]:this.deck).pop();
      if(!t)return;
      if(s.drew)s.drew[i]=true;
      hand.push(t);s.phase="discard";
    }else if(this.hundred&&m.t==="extend"){
      if(!s.opened[i]||hand.length<2||s.required!==undefined&&s.required!==m.id)return;
      const j=hand.findIndex(t=>t.id===m.id);
      if(j<0)return;
      const target=targetFor(s.sets,hand[j],s.gosterge);
      if(!target)return;
      const [tile]=hand.splice(j,1);
      const group=s.sets[target.i];
      if(target.side==="left")group.tiles.unshift(tile);
      else group.tiles.push(tile);
      s.required=undefined;
      group.lastAdded={id:tile.id,seat:i};
    }else if(m.t==="discard"){
      const j=hand.findIndex(t=>t.id===m.id);if(j<0)return;
      if(s.required!==undefined)return;
      const [last]=hand.splice(j,1);
      s.discards[i].push(last);
      const won = this.hundred ? !hand.length :
        arrange(hand,s.gosterge,false,false).groups.flat().length===14 ||
        arrange(hand,s.gosterge,true,false).groups.length===7;
      if(won){s.fromHand=s.justOpened===i;s.winner=i;this.finish(last)}
      else{
        if(this.hundred&&(isOkeyTile(last,nextOkey(s.gosterge))||targetFor(s.sets,last,s.gosterge)))s.penalties[i]+=101;
        s.turn=next(1);s.phase="draw";
        s.firstOut=false;s.justOpened=undefined;
        if(!this.deck.length){
          const nextHand=this.hands[s.turn];
          const canFinish=()=>nextHand.some((_,k)=>{
            const rest=[...nextHand];rest[k]=last;
            return arrange(rest,s.gosterge,false,false).groups.flat().length===14||arrange(rest,s.gosterge,true,false).groups.length===7;
          });
          if(s.turn===i||!(this.hundred?mayTake(nextHand,last,s.gosterge,s.opened[s.turn],s.sets):canFinish()))this.finish();
        }
      }
    }else if(this.hundred&&(m.t==="sets"||m.t==="pairs")){
      if(s.opened[i]&&s.opened[i]!==m.t)return;
      const plan=plan101(hand,s.gosterge,m.t==="pairs",s.required);
      if(!legalPlan(plan,m.t==="pairs",s.opened[i],s.required))return;
      s.required=undefined;
      if(!s.sets.length)s.firstOut=true;
      if(!s.opened[i]){
        const pairs=m.t==="pairs",value=pairs?plan.groups.length:plan.points;
        s.openings??=[0,0,0,0];
        s.openings[i]=value;
        s.notice={seat:i,value,pairs};
        s.opened[i]=m.t;s.justOpened=i;
      }
      const used=new Set(plan.groups.flat());
      this.hands[i]=hand.filter(t=>!used.has(t));
      for(const tiles of plan.groups)s.sets.push({seat:i,tiles});
      if(s.players.filter(Boolean).length>1&&s.players.every((id,k)=>!id||s.opened[k]==="pairs"))this.finish();
    }else return;
    this.publish();
  }
  receive(from:string,m:OkeyPacket){
    if(m.t==="leave"&&from===this.host){this.drop(from);return}
    if(m.t!=="state"){if(this.host===this.selfId)this.act(from,m);return}
    const s=m.board;
    const tile=(t:OkeyTile)=>t&&Number.isInteger(t.num)&&t.num>=0&&t.num<=13&&Number.isInteger(t.id)&&t.id>=1&&t.id<=106&&["red","blue","black","yellow"].includes(t.colour);
    if(!s||(s.counts!==undefined&&(!Array.isArray(s.counts)||s.counts.length!==4||s.counts.some(n=>!Number.isInteger(n)||n<0||n>22)))||!tile(s.gosterge)||!Number.isInteger(s.turn)||s.turn<0||s.turn>3||!Number.isInteger(s.left)||s.left<0||s.left>106||
       !Array.isArray(s.discards)||s.discards.length!==4||s.discards.some(p=>!Array.isArray(p)||p.length>106||!p.every(tile))||
       !Array.isArray(s.opened)||!Array.isArray(s.players)||s.players.length!==4||s.players.find(Boolean)!==from||
       !Array.isArray(m.hand)||m.hand.length>22||!m.hand.every(tile)||!Array.isArray(s.sets)||s.sets.length>52||
       s.sets.some(g=>!Array.isArray(g?.tiles)||g.tiles.length>13||(g.lastAdded!==undefined&&(!Number.isInteger(g.lastAdded?.seat)||g.lastAdded.seat<0||g.lastAdded.seat>3))||!g.tiles.every(tile)))return;
    if(this.host&&this.host!==from&&!(this.host===this.selfId&&!this.state.started&&from<this.selfId))return;
    if(s.players.includes(this.selfId)&&s.started&&!m.hand.length&&!(s.phase==="over"&&this.hundred&&s.winner===s.players.indexOf(this.selfId)))return;
    const retry=this.playing&&!s.players.includes(this.selfId)&&this.host===this.selfId;
    s.penalties??=[0,0,0,0];s.totals??=[0,0,0,0];
    this.state=s;this.accept(m.hand);
    if(retry)this.join();
  }
  drop(id:string){
    const i=this.state.players.indexOf(id);if(i<0)return;
    const wasHost=this.host===this.selfId;
    this.state.players[i]=null;
    this.state=lobby(this.state.players);
    this.deck=[];this.hands=four();this.mine=[];
    if(wasHost&&id!==this.selfId)this.publish();else this.paint();
  }
  dispose(){this.melds.dispose();this.group.removeFromParent()}
}
