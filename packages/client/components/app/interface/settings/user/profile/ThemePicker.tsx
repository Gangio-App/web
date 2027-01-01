import { createSignal, onCleanup, onMount } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

function hsv(hex: string, lastHue = 0) {
  const [r,g,b] = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255);
  const v = Math.max(r,g,b), d = v - Math.min(r,g,b);
  const h = !d ? lastHue : 60 * ((6 + (v === r ? (g-b)/d : v === g ? 2+(b-r)/d : 4+(r-g)/d)) % 6);
  return {h, s:v ? d/v : 0, v};
}

function rgb({h,s,v}: ReturnType<typeof hsv>) {
  return "#" + [5,3,1].map(n => {
    const k = (n+h/60)%6;
    return Math.round(255*v*(1-s*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,"0");
  }).join("");
}

export function ThemePicker(props:{initial:string; label:string; change:(hex:string)=>void; close:()=>void}) {
  const {t} = useLingui();
  // Keep the hue even when the current shade is grey or black.
  const [color,setColor] = createSignal(hsv(props.initial));
  const hex = () => rgb(color());
  const clamp = (x:number) => Math.min(1,Math.max(0,x));
  function update(patch:Partial<ReturnType<typeof hsv>>) {
    setColor(previous=>({...previous,...patch}));
    props.change(hex());
  }
  function pick(e:PointerEvent & {currentTarget:HTMLDivElement}) {
    const rect = e.currentTarget.getBoundingClientRect();
    update({s:clamp((e.clientX-rect.left)/rect.width),v:clamp(1-(e.clientY-rect.top)/rect.height)});
  }
  let popup!: HTMLDialogElement;
  onMount(() => {
    const anchor = popup.closest("fieldset")?.querySelector(".theme-colors [aria-expanded=true]");
    popup.showModal();
    function position() {
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const {offsetWidth:w,offsetHeight:h} = popup;
      const below = rect.bottom + 10;
      const above = rect.top - h - 10;
      const top = below+h <= innerHeight-12 ? below : above>=12 ? above : (innerHeight-h)/2;
      popup.style.left = Math.max(12,Math.min(rect.left,innerWidth-w-12))+"px";
      popup.style.top = Math.max(12,top)+"px";
    }
    position();
    window.addEventListener("resize",position);
    onCleanup(()=>{
      window.removeEventListener("resize",position);
      popup.close();
    });
  });
  return <dialog ref={popup} class="theme-picker" aria-label={props.label}
    onPointerDown={e=>{
      if(e.target!==popup)return;
      const r=popup.getBoundingClientRect();
      if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) props.close();
    }}
    onCancel={e=>{e.preventDefault();props.close();}}
    onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();props.close();}}}>
    <strong>{props.label}</strong>
    <div class="shade" role="slider" tabIndex={0} aria-label={props.label}
      aria-valuenow={Math.round(color().v*100)} aria-valuetext={hex()}
      style={{"background-color":"hsl("+color().h+" 100% 50%)"}}
      onPointerDown={e=>{if(e.button===0){e.currentTarget.setPointerCapture(e.pointerId);pick(e);}}}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))pick(e);}}
      onKeyDown={e=>{
        const step=e.shiftKey ? 0.1 : 0.01;
        if(!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key))return;
        e.preventDefault();
        update({s:clamp(color().s+(e.key==="ArrowLeft"?-step:e.key==="ArrowRight"?step:0)),
          v:clamp(color().v+(e.key==="ArrowDown"?-step:e.key==="ArrowUp"?step:0))});
      }}>
      <span style={{left:color().s*100+"%",top:(1-color().v)*100+"%",background:hex()}}/>
    </div>
    <input class="hue" type="range" min="0" max="360" value={color().h}
      aria-label={props.label+" · H°"} onInput={e=>update({h:e.currentTarget.valueAsNumber})}/>
    <div class="picker-tools">
      <i style={{background:hex()}}/>
      <input type="text" aria-label={props.label+" · HEX"} value={hex().toUpperCase()} maxLength={7}
        spellcheck={false} onFocus={e=>e.currentTarget.select()}
        onInput={e=>{
          const val=e.currentTarget.value.trim().replace(/^#/,"");
          if(/^[a-f0-9]{6}$/i.test(val))update(hsv("#"+val,color().h));
        }}
        onBlur={e=>e.currentTarget.value=hex().toUpperCase()}
        onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}}}/>
      <button type="button" aria-label={t`Close`} onClick={props.close}><Symbol size={18}>check</Symbol></button>
    </div>
  </dialog>;
}
