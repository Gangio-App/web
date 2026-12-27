import { Vector3,type Camera, CanvasTexture, PlaneGeometry, MeshBasicMaterial, Group, Mesh, MeshStandardMaterial, type Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type {Board} from "./okey3d";
import {discardCorner,type OkeyTile} from "../okey";

export interface Meld { seat: number; tiles: OkeyTile[]; lastAdded?:{id:number;seat:number} }
const inks = { black:"#211b32", red:"#ce1736", blue:"#005aba", yellow:"#cc6900" };
let shared:Promise<{scene:Group; motion:number[][]}>|undefined;
export function loadTiles(url="/rooms/starcade-tiles.glb",frames?:number[][]){
  return shared??=Promise.all([
    new GLTFLoader().loadAsync(url),
    frames??fetch("/rooms/starcade-motion.json").then(res=>res.json())
  ]).then(([g,motion])=>({scene:g.scene,motion})).catch(e=>{shared=undefined;throw e});
}

// Mesh, embossed numbers and motion samples come directly from Blender.
export class Melds {
  readonly group=new Group();
  private materials=new Map<string,MeshStandardMaterial>();
  private placed=new Map<number,Object3D>();
  private flying=new Map<Object3D,{start:number;x:number;z:number;seat:number}>();
  private bank?:Group;
  private frames:number[][]=[];
  private pending:Meld[]=[];
  private dead=false;
  private stacks=new Group();
  readonly targets=[new Vector3(),new Vector3(),new Vector3()];
  onProject?:(stack:Vector3,left:Vector3,right:Vector3)=>void;
  project(camera:Camera){
    if(!this.onProject)return;
    const [stack,left,right]=this.targets.map(v=>v.clone().applyMatrix4(this.group.matrixWorld).project(camera));
    this.onProject(stack,left,right);
  }
  private previous?:{left:number;turn:number;counts:number[];tops:(OkeyTile|undefined)[]};
  private motions=new Map<Object3D,{start:number;from:number[];to:number[];remove:boolean}>();
  private star?:Mesh<PlaneGeometry,MeshBasicMaterial>;
  private tile(t?:OkeyTile){
    const m=this.bank!.getObjectByName("Tile_"+(t?.num??0))!.clone();
    m.traverse(o=>{
      if(!(o instanceof Mesh))return;
      o.castShadow=true;
      if(t&&o.material.name==="c_ruby"){
        if(!this.materials.has(t.colour))this.materials.set(t.colour,new MeshStandardMaterial({color:inks[t.colour]}));
        o.material=this.materials.get(t.colour)!;
      }
    });
    if(t?.joker){
      if(!this.star){
        const c=document.createElement("canvas");
        c.width=c.height=128;
        const ctx=c.getContext("2d")!;
        ctx.font="110px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
        ctx.fillStyle="#792dad";ctx.fillText("★",64,68);
        this.star=new Mesh(new PlaneGeometry(.05,.05),new MeshBasicMaterial({map:new CanvasTexture(c),transparent:true}));
        this.star.rotation.x=-Math.PI/2;
        this.star.position.y=.0205;
      }
      m.add(this.star.clone());
    }
    return m;
  }
  private layout:number[]=[];
  private racks=new Group();
  private drawn?:{id:number;start:number};
  private arrivals=new Map<Object3D,number>();
  private rackKey="";
  private view?:{b:Board;me?:number;hand:OkeyTile[]};
  setLayout(ids:number[]){
    this.layout=ids;
    this.drawRacks();
  }
  private drawRacks(){
    if(!this.view||!this.bank)return;
    const {b,me,hand}=this.view;
    const key=JSON.stringify([b.started,b.players,b.counts,me,hand,this.layout]);
    if(key===this.rackKey)return;
    this.rackKey=key;
    this.racks.clear();this.arrivals.clear();
    if(!b.started)return;
    if(!this.racks.parent)this.group.add(this.racks);
    b.players.forEach((id,i)=>{
      if(!id)return;
      const rack=new Group();
      rack.rotation.y=i*Math.PI/2;
      this.racks.add(rack);
      const n=i===me?hand.length:b.counts?.[i]??0;
      const split=Math.ceil(n/2);
      const ordered=i===me&&hand.every(t=>this.layout.includes(t.id));
      for(let j=0;j<n;j++){
        const slot=ordered?this.layout.indexOf(hand[j].id):j<split?j:15+j-split;
        const row=Math.floor(slot/15);
        const m=this.tile(i===me?hand[j]:undefined);
        m.position.set((slot%15-7)*.074,.174-row*.108,.669+row*.049);
        m.scale.set(1.20,1.31,1.26);
        m.rotation.x=Math.PI/2;
        if(i===me&&this.drawn?.id===hand[j].id){
          this.arrivals.set(m,this.drawn.start);
          m.visible=false;
        }
        rack.add(m);
      }
    });
  }
  board(b:Board,hundred:boolean,me?:number,hand:OkeyTile[]=[]){
    const old=this.view;
    if(old && me!==undefined && hand.length===old.hand.length+1 && this.previous && b.left<this.previous.left && !matchMedia("(prefers-reduced-motion: reduce)").matches){
      const tile=hand.find(t=>!old.hand.some(h=>h.id===t.id));
      if(tile)this.drawn={id:tile.id,start:performance.now()};
    }else this.drawn=undefined;
    this.view={b,me,hand};
    this.drawRacks();
    if(!this.bank)return;
    const prev=this.previous;
    this.stacks.clear();
    for(const [m,f] of this.motions)if(!f.remove){m.removeFromParent();this.motions.delete(m)};
    if(!this.stacks.parent)this.group.add(this.stacks);
    if(!b.started){
      this.previous=undefined;
      for(const m of this.motions.keys())m.removeFromParent();
      this.motions.clear();return;
    }
    const deckZ=hundred?-.46:0;
    const seat=(i:number)=>[Math.sin(i*Math.PI/2)*.65,.17,Math.cos(i*Math.PI/2)*.65];
    const put=(m:Object3D,p:number[])=>{m.position.set(p[0],p[1],p[2]);this.stacks.add(m)};
    const fly=(m:Object3D,from:number[],to:number[],remove=false)=>{
      if(matchMedia("(prefers-reduced-motion: reduce)").matches){if(!remove)put(m,to);return}
      this.group.add(m);this.motions.set(m,{start:performance.now(),from,to,remove});
    };
    const yaw=(me??0)*Math.PI/2;
    const center=(x:number,y:number)=>[x*Math.cos(yaw)+deckZ*Math.sin(yaw),y,deckZ*Math.cos(yaw)-x*Math.sin(yaw)];
    const deck=(i:number)=>center((i%6-2.5)*.064,.002+Math.floor(i/6)*.022);
    this.targets[0].fromArray(center(0,.04));
    this.targets[2].set(.48,.04,.205).applyAxisAngle(new Vector3(0,1,0),yaw);
    this.targets[1].set(-.48,.04,.205).applyAxisAngle(new Vector3(0,1,0),yaw);
    const count=Math.min(24,Math.ceil(b.left/4));
    for(let i=0;i<count;i++){const m=this.tile();m.rotation.y=yaw;put(m,deck(i))}
    const marker=this.tile(b.gosterge);
    marker.rotation.y=(me??0)*Math.PI/2;
    put(marker,center(-.25,.003));
    if(prev&&b.left<prev.left)fly(this.tile(),deck(Math.max(0,count-1)),seat(prev.turn),true);
    b.discards.forEach((pile,i)=>{
      const corner=discardCorner(b.players,i,me);
      const a=(me??0)*Math.PI/2;
      const x=corner<2 ? .48 : -.48,z=corner===0||corner===3 ? .205 : -.27;
      const pos=(n:number)=>[x*Math.cos(a)+z*Math.sin(a),.004+Math.min(3,n)*.028,z*Math.cos(a)-x*Math.sin(a)];
      if(prev&&pile.length<prev.counts[i]){
        const taken=this.tile(prev.tops[i]);
        taken.rotation.y=a;
        fly(taken,pos(pile.length),seat(prev.turn),true);
      }
      for(let j=Math.max(0,pile.length-4);j<pile.length;j++){
        const m=this.tile(pile[j]),p=pos(j-Math.max(0,pile.length-4));
        m.rotation.y=a; m.scale.setScalar(1.35);
        if(prev&&j===pile.length-1&&pile.length>prev.counts[i])fly(m,seat(i),p);
        else put(m,p);
      }
    });
    this.previous={left:b.left,turn:b.turn,tops:b.discards.map(p=>p.at(-1)),counts:b.discards.map(p=>p.length)};
  }
  async init(){
    const {scene,motion}=await loadTiles();
    if(this.dead)return;
    this.bank=scene;this.frames=motion;
    this.set(this.pending,false);
  }
  set(groups:Meld[],animate=true){
    if(!this.bank){this.pending=groups;return}
    const ids=new Set(groups.flatMap(g=>g.tiles.map(t=>t.id)));
    for(const [id,m] of this.placed)if(!ids.has(id)){
      this.flying.delete(m);this.placed.delete(id);m.removeFromParent();
    }
    const yaw=(this.view?.me??0)*Math.PI/2;
    // Start a new row for pairs and shrink only as more groups arrive.
    const rows: {g:Meld;offset:number}[][]=[];
    const width=ids.size<56?13:17;
    let col=0,delay=0;
    for(const g of groups){
      const last=rows.at(-1);
      if(!last||col+g.tiles.length>width||(last[0].g.tiles.length===2)!==(g.tiles.length===2)){
        rows.push([]);col=0;
      }
      rows.at(-1)!.push({g,offset:col});
      col+=g.tiles.length+.5;
    }
    const scale=Math.min(.79/(width*.059),.59/(Math.max(1,rows.length)*.086));
    for(const [row,line] of rows.entries()){
      const end=line.at(-1)!;
      const half=(end.offset+end.g.tiles.length-1)/2;
    for(const {g:{tiles,seat,lastAdded},offset} of line){
      col=offset;
      for(const tile of tiles){
        const dx=(col++-half)*.059*scale,dz=-.055+(row-(rows.length-1)/2)*.086*scale;
        const x=dx*Math.cos(yaw)+dz*Math.sin(yaw),z=dz*Math.cos(yaw)-dx*Math.sin(yaw);
        let m=this.placed.get(tile.id);
        if(!m){
          m=this.tile(tile);m.scale.setScalar(.78);
          this.placed.set(tile.id,m);this.group.add(m);
          if(animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches)
            this.flying.set(m,{start:performance.now()+delay++*42,x,z,seat:lastAdded?.id===tile.id?lastAdded.seat:seat});
        }
        m.scale.setScalar(scale);
        const flight=this.flying.get(m);
        if(flight){flight.x=x;flight.z=z}
        else {m.position.set(x,.001,z);m.rotation.y=yaw}
      }
      }
    }
    this.update();
  }
  update(){
    const now=performance.now();
    for(const [m,start] of this.arrivals){
      const frame=Math.floor((now-start-180)*.072);
      if(frame<0)continue;
      m.visible=true;
      const [u,,tilt]=this.frames[Math.min(frame,this.frames.length-1)];
      m.rotation.x=Math.PI/2+Math.PI*(1-u)+tilt;
      if(frame>=this.frames.length-1){
        m.rotation.x=Math.PI/2;this.arrivals.delete(m);this.drawn=undefined;
      }
    }
    for(const [m,f] of this.motions){
      const i=Math.min(this.frames.length-1,Math.floor((now-f.start)*.048));
      const [u,h,tilt,stretch]=this.frames[i];
      const at=(k:number)=>f.from[k]*(1-u)+f.to[k]*u;
      m.position.set(at(0),at(1)+h*(f.remove?u*1.6:1),at(2));
      m.rotation.x=f.remove?-.5*Math.sin(Math.PI*u):tilt;
      m.scale.y=m.scale.x*stretch;
      if(i===this.frames.length-1){
        this.motions.delete(m);
        if(f.remove)m.removeFromParent();else this.stacks.add(m);
      }
    }
    for(const [m,f] of this.flying){
      const i=Math.min(this.frames.length-1,Math.max(0,Math.floor((now-f.start)*.04)));
      const [travel,h,tilt,stretch]=this.frames[i],w=1-travel,a=f.seat*Math.PI/2;
      m.visible=now>=f.start;
      m.position.set(f.x*travel+Math.sin(a)*.67*w,.001+h,f.z*travel+Math.cos(a)*.67*w);
      m.rotation.set(tilt,a*w+(this.view?.me??0)*Math.PI/2*travel,0,"YXZ");m.scale.y=m.scale.x*stretch;
      if(i===this.frames.length-1)this.flying.delete(m);
    }
    return this.flying.size>0||this.motions.size>0;
  }
  dispose(){this.dead=true;this.star?.geometry.dispose();this.star?.material.map?.dispose();this.star?.material.dispose();this.materials.forEach(m=>m.dispose());this.group.removeFromParent()}
}
