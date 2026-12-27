import {Group} from "three";
import {type OkeyTile,makeDeck} from "../okey";
import {type Meld,Melds} from "./melds";
import {arrange,targetFor} from "./sets";

export interface Board {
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
type Request={t:"join"|"leave"|"start"|"draw"|"take"|"pairs"|"sets"}|{t:"discard"|"extend";id:number};
export type OkeyPacket={table?:number}&(Request|{t:"state";board:Board;hand:OkeyTile[]});
export interface OkeyView {state:Board;hand:OkeyTile[];me?:number;hundred:boolean}
const four=()=>Array.from({length:4},()=>[] as OkeyTile[]);
function lobby(players:(string|null)[]=[null,null,null,null]):Board{
  return {players,started:false,turn:0,phase:"draw",left:0,gosterge:{id:1,colour:"red",num:1},discards:four(),sets:[],opened:[null,null,null,null]};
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
      const deck=makeDeck();
      this.state.gosterge=deck.splice(deck.findIndex(t=>!t.joker),1)[0];
      this.hands=four();
      for(let j=0;j<4;j++)if(s.players[j])this.hands[j]=deck.splice(0,(this.hundred?21:14)+Number(i===j));
      this.deck=deck;this.state.started=true;this.state.turn=i;this.state.phase="discard";this.publish();return;
    }
    if(!s.started||i!==s.turn||s.phase==="over")return;
    const hand=this.hands[i];
    const next=(d:number)=>{let j=i;do{j=(j+d+4)%4}while(!s.players[j]);return j};
    if(s.phase==="draw"){
      if(m.t!=="take"&&m.t!=="draw")return;
      if(m.t==="take" && next(-1)===i)return;
      const t=(m.t==="take"?s.discards[next(-1)]:this.deck).pop();
      if(!t)return;
      hand.push(t);s.phase="discard";
    }else if(this.hundred&&m.t==="extend"){
      if(!s.opened[i]||hand.length<2)return;
      const j=hand.findIndex(t=>t.id===m.id);
      if(j<0)return;
      const target=targetFor(s.sets,hand[j],s.gosterge);
      if(!target)return;
      const [tile]=hand.splice(j,1);
      const group=s.sets[target.i];
      if(target.side==="left")group.tiles.unshift(tile);
      else group.tiles.push(tile);
      group.lastAdded={id:tile.id,seat:i};
    }else if(m.t==="discard"){
      const j=hand.findIndex(t=>t.id===m.id);if(j<0)return;
      s.discards[i].push(hand.splice(j,1)[0]);
      const won = this.hundred ? !hand.length :
        arrange(hand,s.gosterge,false,false).groups.flat().length===14 ||
        arrange(hand,s.gosterge,true,false).groups.length===7;
      if(won){
        s.phase="over";s.winner=i;
      }else if(!this.deck.length)s.phase="over";
      else{s.turn=next(1);s.phase="draw"}
    }else if(this.hundred&&(m.t==="sets"||m.t==="pairs")){
      const plan=arrange(hand,s.gosterge,m.t==="pairs",true,true);
      if(!plan.groups.length||(!s.opened[i]&&(m.t==="pairs"?plan.groups.length<5:plan.points<101)))return;
      if(s.opened[i]==="pairs"&&m.t==="sets")return;
      s.opened[i]??=m.t;
      const used=new Set(plan.groups.flat());
      this.hands[i]=hand.filter(t=>!used.has(t));
      for(const tiles of plan.groups)s.sets.push({seat:i,tiles});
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
