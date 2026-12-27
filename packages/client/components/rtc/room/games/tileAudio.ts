// Short inharmonic ceramic impacts, generated only after a gesture.
export function tileAudio(){
  let ctx:AudioContext|undefined;
  return {
    unlock(){
      if(typeof AudioContext==="undefined")return;
      ctx??=new AudioContext();
      if(ctx.state==="suspended")void ctx.resume();
    },
    hit(kind:"slide"|"land"|"open"){
      if(ctx?.state!=="running")return;
      const c=ctx;
      const strikes=kind==="open"?4:kind==="land"?2:1;
      for(let j=0;j<strikes;j++){
        const at=c.currentTime+j*(kind==="open"?.075:.033);
        const buffer=c.createBuffer(1,Math.floor(c.sampleRate*.095),c.sampleRate);
        const data=buffer.getChannelData(0);
        const pitch=kind==="slide"?720:1020+Math.random()*110;
        for(let i=0;i<data.length;i++){
          const t=i/c.sampleRate,w=t*pitch*2*Math.PI;
          data[i]=(.052*Math.sin(w)+.03*Math.sin(w*2.39)+.016*Math.sin(w*4.11)+.075*(Math.random()-.5))*Math.exp(-t*(kind==="slide"?155:82));
        }
        const src=c.createBufferSource();
        src.buffer=buffer;src.connect(c.destination);src.start(at);
      }
    },
    dispose(){void ctx?.close()}
  };
}
