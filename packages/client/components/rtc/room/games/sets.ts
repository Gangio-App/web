import {type OkeyTile,isOkeyTile,nextOkey} from "../okey";

// Each physical copy has its own bit. Disjoint groups cannot spend a joker twice.
export function arrange(hand:OkeyTile[],indicator:OkeyTile,pairs:boolean,hundred:boolean,keepOne=false){
  const wild=nextOkey(indicator);
  const keys=hand.map(t=>t.joker?wild:t);
  const choices=new Map<number,{mask:number;tiles:OkeyTile[];points:number;weight:number}>();
  function add(ids:number[],points:number){
    const mask=ids.reduce((m,i)=>m|1<<i,0);
    if((choices.get(mask)?.points??-1)>=points)return;
    const weight=pairs?1:(hundred?points:ids.length)*100-1;
    choices.set(mask,{mask,tiles:ids.map(i=>hand[i]),points,weight});
  }
  const colors=["red","blue","black","yellow"];
  const jokers=hand.map(t=>isOkeyTile(t,wild));
  const options=(c:string,n:number)=>keys.flatMap((k,i)=>jokers[i]||k.colour===c&&k.num===n?[i]:[]);
  if(pairs){
    for(let i=0;i<hand.length;i++)for(let j=i+1;j<hand.length;j++)
      if(jokers[i]||jokers[j]||keys[i].colour===keys[j].colour&&keys[i].num===keys[j].num)add([i,j],0);
  }else{
    function match(parts:number[][],points:number,ids:number[]=[]){
      if(parts.length===ids.length)return add(ids,points);
      for(const i of parts[ids.length])if(!ids.includes(i))match(parts,points,[...ids,i]);
    }
    for(let n=1;n<=13;n++){
      const group=colors.map(c=>options(c,n));
      match(group,4*n);
      for(let j=0;j<4;j++)match(group.filter((_,k)=>j!==k),3*n);
      // Longer runs split into groups of 3 to 5 without losing points.
      for(const color of colors){
        const parts:number[][]=[];
        for(let last=n;last<=Math.min(n+4,hundred?13:14);last++){
          const candidates=options(color,last===14?1:last);
          if(!candidates.length)break;
          parts.push(candidates);
          if(parts.length>=3)match(parts,(last+n)*parts.length/2);
        }
      }
    }
  }
  const by=hand.map(()=>[] as (typeof choices extends Map<number,infer G>?G:never)[]);
  for(const g of choices.values())by[31-Math.clz32(g.mask&-g.mask)].push(g);
  type Plan={score:number;points:number;groups:OkeyTile[][]};
  const memo=new Map<number,Plan>();
  function solve(mask:number,reserve:boolean):Plan{
    if(!mask)return {score:reserve?-Infinity:0,points:0,groups:[]};
    const key=reserve?-mask:mask, cached=memo.get(key);
    if(cached)return cached;
    const bit=mask&-mask;
    let best=solve(mask^bit,false);
    for(const g of by[31-Math.clz32(bit)]){
      if((mask&g.mask)!==g.mask)continue;
      const tail=solve(mask^g.mask,reserve);
      if(tail.score+g.weight>best.score)best={score:tail.score+g.weight,points:tail.points+g.points,groups:[g.tiles,...tail.groups]};
    }
    memo.set(key,best);
    return best;
  }
  return solve((1<<hand.length)-1,keepOne);
}

// 101 melds stay in their original order. A false joker represents the
// printed value of the okey. A real okey fills one missing position.
export function extension(tiles:OkeyTile[], tile:OkeyTile, indicator:OkeyTile){
  if(tiles.length<3||tiles.length>=13)return;
  const wild=nextOkey(indicator);
  const value=(t:OkeyTile)=>isOkeyTile(t,wild)?undefined:t.joker?wild:t;
  const values=tiles.map(value);
  const anchor=values.findIndex(Boolean);
  if(anchor<0)return;
  const first=values[anchor]!;
  const added=value(tile);
  const start=first.num-anchor, end=start+tiles.length-1;
  if(start>=1&&end<=13&&values.every((v,i)=>!v||v.colour===first.colour&&v.num===start+i)){
    if(end<13&&(!added||added.colour===first.colour&&added.num===end+1))return "right";
    if(start>1&&(!added||added.colour===first.colour&&added.num===start-1))return "left";
  }
  if(tiles.length===3){
    const colors=new Set<string>();
    for(const v of [...values,added]){
      if(!v)continue;
      if(v.num!==first.num||colors.has(v.colour))return;
      colors.add(v.colour);
    }
    return "right";
  }
}

export function targetFor(groups:{tiles:OkeyTile[]}[],tile:OkeyTile,indicator:OkeyTile){
  for(let i=0;i<groups.length;i++){
    const side=extension(groups[i].tiles,tile,indicator);
    if(side)return {i,side};
  }
}
