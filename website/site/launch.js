const localText=window.siteText || (text=>text);
const $=s=>document.querySelector(s),all=s=>document.querySelectorAll(s);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const toggle=$('.menu'),closeMenu=()=>toggle.setAttribute('aria-expanded','false');
toggle.onclick=()=>toggle.setAttribute('aria-expanded',toggle.getAttribute('aria-expanded')!=='true');
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenu()});
document.addEventListener('click',e=>{if(!toggle.contains(e.target))closeMenu()});
const compact=matchMedia('(max-width:550px)');
function footer(){all('footer details').forEach(el=>el.open=true)}
footer();compact.addEventListener('change',footer);
if($('.os')){
 const id=/iPhone|iPad/.test(navigator.userAgent)?'ios':/Android/.test(navigator.userAgent)?'android':/Windows/.test(navigator.userAgent)?'windows':/Macintosh/.test(navigator.userAgent)?'mac':/Linux/.test(navigator.userAgent)?'linux':'windows';
 const choice=$('#'+id+' a');
 $('.os').href=!['ios','windows'].includes(id)?'#'+id:choice.href;
 $('.os').innerHTML=!['ios','windows'].includes(id)?'View '+$('#'+id+' h3').textContent+' options ↓':choice.innerHTML;
}
all('.react').forEach(btn=>btn.onclick=()=>{const pressed=btn.getAttribute('aria-pressed')==='true';btn.setAttribute('aria-pressed',!pressed);btn.textContent=pressed?'🔥  2':'🔥  3'});
all('[data-room]').forEach(btn=>btn.onclick=()=>{
 const root=btn.closest('.preview-room'),pic=root.querySelector('img');
 root.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b===btn));
 pic.src='/site/'+btn.dataset.room+'.webp';pic.alt='Gangio · '+(btn.querySelector('img')?.alt || btn.textContent);
 if(!reduced.matches)pic.animate([{opacity:.55,scale:.98},{opacity:1,scale:1}],{duration:280});
});
const observer=new IntersectionObserver(entries=>entries.forEach(({target:t,isIntersecting:visible})=>{
 if(t.tagName!=='VIDEO'){if(visible)t.classList.add('seen');return}
 if(!visible||t.hidden){t.pause();return}
 if(reduced.matches||navigator.connection?.saveData||t.dataset.paused)return;
 if(!t.src)t.src=t.dataset.src;
 t.play().catch(()=>{});
}),{threshold:.16});
all('.feature,video').forEach(el=>observer.observe(el));
all('video').forEach(v=>{
 v.tabIndex=0;
 v.setAttribute('role','button');
 const update=()=>v.setAttribute('aria-label',localText(v.paused?'Play gameplay':'Pause gameplay'));
 v.onpause=v.onplay=update;update();
 v.onclick=()=>{if(v.paused){delete v.dataset.paused;if(!v.src)v.src=v.dataset.src;v.play().catch(()=>{v.controls=true})}else{v.dataset.paused='true';v.pause()}};
 v.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();v.click()}};
});
const header=$('header'),sky=$('.sky');
let pending=false;
function move(){
 pending=false;
 header.classList.toggle('scrolled',scrollY>14);
 if(!reduced.matches&&scrollY<1600)sky.style.setProperty('--shift',scrollY*.17+'px')
}
move();addEventListener('scroll',()=>{if(!pending){pending=true;requestAnimationFrame(move)}},{passive:true});
const hero=$('.devices');
if(hero&&matchMedia('(pointer:fine)').matches&&!reduced.matches){
 hero.onpointermove=e=>{const r=hero.getBoundingClientRect();hero.style.setProperty('--ry',((e.clientX-r.left)/r.width-.5)*8+'deg');hero.style.setProperty('--rx',(.5-(e.clientY-r.top)/r.height)*7+'deg')};
 hero.onpointerleave=()=>{hero.style.removeProperty('--ry');hero.style.removeProperty('--rx')};
}
all('.tools').forEach(row=>{
 const lineup=row.previousElementSibling;
 const status=lineup.previousElementSibling.querySelector('span');
 const states=['muted','camera','deafened','disconnected'];
 const labels=['Mute','Camera','Deafen','Disconnect'];
 const controls=[...row.children].map((svg,index)=>{
   const button=document.createElement('button');
   button.type='button';
   button.title=localText(labels[index])+'';
   button.setAttribute('aria-label',button.title);
   button.setAttribute('aria-pressed','false');
   svg.replaceWith(button);button.append(svg);
   button.onclick=()=>{
     const on=lineup.classList.toggle(states[index]);
     button.setAttribute('aria-pressed',String(on));
     if(index===3){
       controls.slice(0,3).forEach(el=>el.disabled=on);
       button.title=localText(on?'Reconnect':'Disconnect');
       button.setAttribute('aria-label',button.title)
     }
     status.textContent=localText(lineup.classList.contains('disconnected')?'Disconnected':lineup.classList.contains('deafened')?'Deafened':lineup.classList.contains('muted')?'Mic muted':lineup.classList.contains('camera')?'Camera on':'Voice connected');
   };
   return button
 })
});

all('.chat').forEach(chat=>{
 const base=chat.querySelector('.react');
 const row=document.createElement('section');row.className='emotes';base.replaceWith(row);
 ['🔥','😂','💜'].forEach((emoji,i)=>{
  const button=base.cloneNode(false);row.append(button);
  button.setAttribute('aria-label',localText('Try reacting to the message')+' '+emoji);
  const draw=on=>{button.textContent=emoji+' '+([2,4,1][i]+Number(on));button.setAttribute('aria-pressed',on)};
  draw(false);
  button.onclick=()=>{
   const active=button.getAttribute('aria-pressed')!=='true';draw(active);
   if(active&&!reduced.matches)for(let k=-1;k<=1;k++){
    const bit=document.createElement('span');bit.textContent=emoji;bit.setAttribute('aria-hidden','true');button.append(bit);
    bit.animate([{transform:'translate(0,0) scale(.7)'},{transform:'translate('+k*36+'px,-'+(k?68:98)+'px) rotate('+k*20+'deg)',opacity:0}],{duration:850,delay:Math.abs(k)*75,fill:'both'}).finished.then(()=>bit.remove());
   }
  };
 });
 const last=chat.querySelector('div:last-of-type span').lastChild;
 if(last.nodeType!==3||reduced.matches)return;
 const msg=last.textContent.trim(),typing=document.createElement('span');last.replaceWith(typing);typing.textContent=msg;
 const watch=new IntersectionObserver(entries=>{
   if(!entries[0].isIntersecting)return;
   watch.disconnect();typing.textContent=({tr:'Yazıyor…',de:'Schreibt…',pl:'Pisze…',ru:'Печатает…'})[document.documentElement.lang]||'Typing…';
   let k=0;
   setTimeout(function type(){typing.textContent=msg.slice(0,++k);if(k<msg.length)setTimeout(type,65)},1150);
 },{threshold:.6});watch.observe(chat);
});
all('.preview-room').forEach(room=>{
 const photo=room.querySelector('img');photo.draggable=false;
 photo.tabIndex=0;photo.setAttribute('aria-label','Drag to pan the room or use the arrow keys');
 let x=0,y=0,start;
 const pan=(a,b)=>{
  const box=room.getBoundingClientRect();
  x=Math.max(-box.width*.15,Math.min(box.width*.15,a));
  y=Math.max(-box.height*.15,Math.min(box.height*.15,b));
  photo.style.transform='translate('+x+'px,'+y+'px) scale(1.32)';
 };
 photo.onpointerdown=e=>{
  start=[e.clientX-x,e.clientY-y];photo.setPointerCapture(e.pointerId);photo.classList.add('moving')
 };
 photo.onpointermove=e=>{if(start)pan(e.clientX-start[0],e.clientY-start[1])};
 photo.onlostpointercapture=()=>{start=null;photo.classList.remove('moving')};
 photo.onkeydown=e=>{
  const dir={ArrowLeft:[20,0],ArrowRight:[-20,0],ArrowUp:[0,20],ArrowDown:[0,-20]}[e.key];
  if(dir){e.preventDefault();pan(x+dir[0],y+dir[1])}
 };
 room.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{x=y=0;photo.style.transform=''}));
});



all('.signal').forEach(button=>{
 const hide=()=>button.classList.remove('show');
 const show=()=>button.classList.add('show');
 button.onpointerenter=e=>{if(e.pointerType==='mouse')show()};
 button.onpointerleave=e=>{if(e.pointerType==='mouse')hide()};
 button.onfocus=()=>{if(button.matches(':focus-visible'))show()};
 button.onblur=hide;
 button.onclick=e=>{if(e.detail && !matchMedia('(hover:hover)').matches)button.classList.toggle('show');else show()};
 document.addEventListener('pointerdown',e=>{if(!button.contains(e.target))hide()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()});
});
