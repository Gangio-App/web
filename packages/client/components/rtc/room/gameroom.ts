import {Color, DirectionalLight, Group, HemisphereLight, PointLight, Mesh} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HUES } from "./lights";
import type {RoomBuild} from "./rooms";

// Coordinate system of art/rooms/starcade_web.py. No demo characters or static hands.
export function gameRoom(): RoomBuild {
  const group = new Group();
  const key=new DirectionalLight(0xfff0dd,2.1);
  key.position.set(3,9,4);
  key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:.1,far:28});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.018;
  const fill = new HemisphereLight(0xfff6ff,0xd5afff,2);
  const rim = new DirectionalLight(0xa77bff,1.05);
  rim.position.set(-5,3,-4);
  group.add(key,fill,rim);
  const lamps=[
    new PointLight(0xffddb6,1.35,3.8,2),
    new PointLight(0xffddb6,1.35,3.8,2),
    new PointLight(0x9fe5ff,3.2,6,2),
    new PointLight(0xff87d3,3.2,6,2)
  ];
  lamps[0].position.set(-.6,2.38,-1.75);
  lamps[1].position.set(-2.45,2.38,1.72);
  lamps[2].position.set(-3.88,2.1,-1.615);
  lamps[3].position.set(2.32,2.1,1.675);
  group.add(...lamps);
  let party = false;
  let dead=false;
  const release=(root:Group)=>root.traverse(o=>{
    if(o instanceof Mesh){
      o.geometry.dispose();
      for(const m of [o.material].flat())m.dispose();
    }
  });
  const chess=[{x:-3.88,z:-1.615},{x:2.32,z:1.675}].map(p=>({...p,y:.732,r:1.48}));
  const okey=[{x:-.6,z:-1.75},{x:-2.45,z:1.72}].map(p=>({...p,y:.703,r:1.63}));
  return {
    group, background:new Color("#ffcfdf"), spawn:{x:0,z:3.64},
    bounds:{minX:-6.22,maxX:6.22,minZ:-4.79,maxZ:4.7},
    door:{x:0,z:4.78,to:"lounge"},stations:{chess,okey},
    seats: [-1,1].flatMap(a=>[-1,1].map(b=>({id:"cloud"+a+b,x:5.48*a,y:.48,z:2.53+b*.47,yaw:-a*Math.PI/2}))),
    obstacles:[
      ...chess.map(({x,z})=>({x,z,r:.78})),...okey.map(({x,z})=>({x,z,r:.99})),
      ...[-.65,0,.65].map(d=>({x:3.38,z:-1.55+d,r:.92})),
      ...[-1,1].map(a=>({x:5.61*a,z:2.53,r:.61})),
      {x:5.58,z:-1.98,r:.52},
      ...[2.2,3.35,4.5,5.65].map(x=>({x,z:-4.68,r:.79})),
    ],
    heightAt(x,z){
      if(x< -5.08 && z<.44)return Math.min(2.04,.204*Math.ceil((.44-z)/.356));
      return x< -2.57 && z< -3.2 ? 2.04:0;
    },
    ready:(async()=>{
      const res=await fetch("/rooms/starcade.bin");
      if(!res.ok||!res.body)throw Error("Starcade asset unavailable");
      const data=await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      const {scene}=await new GLTFLoader().parseAsync(data,"");
      if(dead)return release(scene);
      scene.traverse(o=>{if(o instanceof Mesh)o.castShadow=o.receiveShadow=true});
      group.add(scene);
    })(),
    lights:["room","cove","pool","sconces"],
    setLights(off){
      const dim = off.includes("room");
      lamps[0].visible=lamps[1].visible=!off.includes("pool");
      lamps[2].visible=lamps[3].visible=!off.includes("sconces");
      key.intensity = dim ? .45 : 1.77;
      fill.intensity = dim ? .85 : 1.65;
      rim.visible = !off.includes("cove");
      rim.intensity = dim ? 1.65 : .9;
      party = off.includes("hue_party");
      lamps[2].color.set(0x9fe5ff);lamps[3].color.set(0xff87d3);
      rim.color.set(HUES.find(h=>h.id && off.includes(h.id))?.colour ?? "#a77bff");
    },
    update(_dt,time){if(party){rim.color.setHSL((time*.07)%1,.76,.62);lamps[2].color.copy(rim.color);lamps[3].color.setHSL((time*.07+.32)%1,.8,.67)}},
    dispose(){dead=true;release(group);key.shadow.dispose();group.clear()},
  };
}
