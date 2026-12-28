// Run from the web repository after installing workspace dependencies.
// Execute each revision's actual cache callbacks. Stub only the surrounding
// Solid lifecycle, preloader and client; count entries rather than process RAM.
const ts = require(process.env.TYPESCRIPT_DIR || "typescript");
const { execFileSync } = require("node:child_process");
const repo = require("node:path").resolve(__dirname, "../..");
const path = "packages/client/components/app/interface/channels/text/MessageCache.tsx";
function replay(ref, pressure) {
  const src = execFileSync("git", ["-c", "safe.directory=" + repo.replaceAll("\\","/"), "-C",repo,"show",ref+":"+path], {encoding:"utf8"});
  const js = ts.transpile(src,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React,jsxFactory:"render"});
  const stub = {createContext:()=>({}), useClientLifecycle:()=>({}), onMount:f=>f(), onCleanup(){}, createEffect(){},on(){}, RecentHistory:class{clear(){}}};
  const api={}, doc=new EventTarget(),win=new EventTarget();
  new Function("require","exports","render","window","document",js)(()=>stub,api,(_,p)=>p.value,win,doc);
  const cache=api.MessageCache({client:{addListener(){}}});
  const channels=Array.from({length:48},(_,i)=>({id:String(i),type:"DirectMessage"}));
  for (const channel of channels) {
    const messages=Array.from({length:50},(_,i)=>({id:channel.id+"-"+i,content:"x".repeat(256)}));
    cache.manage(channel,{messages,atStart:false,atEnd:true});
  }
  if(pressure) win.dispatchEvent(new Event("gangio:trim"));
  const retained=channels.map(c=>cache.unmanage(c)).filter(Boolean);
  return {ref,pressure,channels:retained.length,messages:retained.reduce((n,r)=>n+r.messages.length,0)};
}
for (const ref of ["b0272425","67e51162"]) for (const pressure of [false,true]) console.log(JSON.stringify(replay(ref,pressure)));
