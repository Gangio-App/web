import { Group, Mesh, MeshStandardMaterial, type Object3D } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { OkeyTile } from "../okey";

export interface Meld { seat: number; tiles: OkeyTile[] }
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
  private previous?:{left:number;turn:number;counts:number[]};
  private motions=new Map<Object3D,{start:number;from:number[];to:number[];remove:boolean}>();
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
    return m;
  }
  board(b:{started:boolean;left:number;turn:number;discards:OkeyTile[][];gosterge:OkeyTile},hundred:boolean){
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
    const seat=(i:number)=>[Math.sin(i*Math.PI/2)*.65,.045,Math.cos(i*Math.PI/2)*.65];
    const put=(m:Object3D,p:number[])=>{m.position.set(p[0],p[1],p[2]);this.stacks.add(m)};
    const fly=(m:Object3D,from:number[],to:number[],remove=false)=>{
      if(matchMedia("(prefers-reduced-motion: reduce)").matches){if(!remove)put(m,to);return}
      this.group.add(m);this.motions.set(m,{start:performance.now(),from,to,remove});
    };
    const deck=(i:number)=>[(i%6-2.5)*.064,.002+Math.floor(i/6)*.022,deckZ];
    const count=Math.min(24,Math.ceil(b.left/4));
    for(let i=0;i<count;i++)put(this.tile(),deck(i));
    put(this.tile(b.gosterge),[-.25,.003,deckZ]);
    if(prev&&b.left<prev.left)fly(this.tile(),deck(Math.max(0,count-1)),seat(prev.turn),true);
    b.discards.forEach((pile,i)=>{
      const a=i*Math.PI/2+Math.PI/4;
      const pos=(n:number)=>[Math.sin(a)*.75,.004+Math.min(3,n)*.022,Math.cos(a)*.75];
      if(prev&&pile.length<prev.counts[i])fly(this.tile(),pos(pile.length),seat(prev.turn),true);
      for(let j=Math.max(0,pile.length-4);j<pile.length;j++){
        const m=this.tile(pile[j]),p=pos(j-Math.max(0,pile.length-4));
        m.rotation.y=i*Math.PI/2;
        if(prev&&j===pile.length-1&&pile.length>prev.counts[i])fly(m,seat(i),p);
        else put(m,p);
      }
    });
    this.previous={left:b.left,turn:b.turn,counts:b.discards.map(p=>p.length)};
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
    let row=0,col=0,delay=0;
    for(const {tiles,seat} of groups){
      if(col+tiles.length>17){row++;col=0}
      for(const tile of tiles){
        const x=(col++-8)*.059,z=-.345+row*.085;
        let m=this.placed.get(tile.id);
        if(!m){
          m=this.tile(tile);
          this.placed.set(tile.id,m);this.group.add(m);
          if(animate&&!matchMedia("(prefers-reduced-motion: reduce)").matches)
            this.flying.set(m,{start:performance.now()+delay++*42,x,z,seat});
        }
        if(!this.flying.has(m))m.position.set(x,.001,z);
      }
      col+=.55;
    }
    this.update();
  }
  update(){
    const now=performance.now();
    for(const [m,f] of this.motions){
      const i=Math.min(this.frames.length-1,Math.floor((now-f.start)*.048));
      const [u,h,tilt,stretch]=this.frames[i];
      const at=(k:number)=>f.from[k]*(1-u)+f.to[k]*u;
      m.position.set(at(0),at(1)+h*(f.remove?u*1.6:1),at(2));
      m.rotation.x=f.remove?-.5*Math.sin(Math.PI*u):tilt;
      m.scale.y=stretch;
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
      m.rotation.set(tilt,a*w,0,"YXZ");m.scale.y=stretch;
      if(i===this.frames.length-1)this.flying.delete(m);
    }
    return this.flying.size>0;
  }
  dispose(){this.dead=true;this.materials.forEach(m=>m.dispose());this.group.removeFromParent()}
}
