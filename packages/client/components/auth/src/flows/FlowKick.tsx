import { Show, createSignal, onCleanup, onMount } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { useParams } from "@solidjs/router";
import { kickPost } from "@revolt/common/lib/kick";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { IconAction, TextInput } from "@revolt/app/interface/settings/_layout/Fields";
import { CircularProgress } from "@revolt/ui";
import { Primary } from "./AuthUI";
import { FlowTitle } from "./Flow";

export default function FlowKick() {
  const { t } = useLingui();
  const params = useParams();
  const [ticket, setTicket] = createSignal("");
  const [loading, setLoading] = createSignal(true);
  const [seconds, setSeconds] = createSignal(0);
  const [copied, setCopied] = createSignal(false);
  const [visible, setVisible] = createSignal(false);
  const [returned, setReturned] = createSignal(false);
  let channel: BroadcastChannel | undefined, timer: number | undefined, disposed = false;
  onCleanup(() => { disposed = true; channel?.close(); clearInterval(timer); });
  onMount(async () => {
    try {
      if (params.status) return;
      const result = await kickPost("/return", {});
      if (disposed) return;
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel("kick-" + result.challenge);
        channel.onmessage = event => {
          if (event.data !== "received") return;
          setTicket("");
          setReturned(true);
          clearInterval(timer);
          window.close();
        };
        channel.postMessage(result.ticket);
      }
      if (!result.ticket) return;
      const end = Date.now() + result.remaining;
      setTicket(result.ticket);
      const tick = () => {
        setSeconds(Math.max(0, Math.ceil((end-Date.now())/1000)));
        if (!seconds()) { clearInterval(timer); setTicket(""); }
      };
      timer = window.setInterval(tick, 1000);
      tick();
    } catch { setTicket(""); }
    finally { setLoading(false); }
  });
  async function copy() {
    try { await navigator.clipboard.writeText(ticket()); setCopied(true); }
    catch { setVisible(true); document.querySelector<HTMLInputElement>("#kick-ticket")?.select(); }
  }
  return <div style={{display:"grid",gap:"14px"}}>
    <img src="/kick.svg" alt="Kick" width="38" height="38" />
    <Show when={!loading()} fallback={<CircularProgress />}>
      <FlowTitle subtitle={ticket() ? t`Paste this code in Gangio. Never share it with anyone.`
        : returned() ? t`Return to Gangio` : t`Kick connection failed. Try again.`}>
        {ticket() ? t`Kick return code` : "Gangio × Kick"}
      </FlowTitle>
      <Show when={ticket()} fallback={<Primary type="button" onClick={()=>{window.close(); if (!window.closed) location.replace("/login");}}>{t`Return to Gangio`}</Primary>}>
        <div style={{display:"grid","grid-template-columns":"minmax(0,1fr) auto","align-items":"center",gap:"8px"}}>
          <TextInput id="kick-ticket" aria-label={t`Kick return code`} type={visible()?"text":"password"}
            readOnly autocomplete="off" value={ticket()} onClick={e=>e.currentTarget.select()} />
          <IconAction type="button" aria-label={visible()?t`Hide`:t`Show code`} onClick={()=>setVisible(!visible())}>
            <Symbol size={20}>{visible()?"visibility_off":"visibility"}</Symbol>
          </IconAction>
        </div>
        <Primary type="button" onClick={copy}>
          <span style={{display:"inline-flex","align-items":"center",gap:"8px"}}>
            <Symbol size={18}>{copied()?"check":"content_copy"}</Symbol>{copied()?t`Copied`:t`Copy code`}
          </span>
        </Primary>
        <small style={{"text-align":"center","font-variant-numeric":"tabular-nums"}}>{t`Expires in`} {Math.floor(seconds()/60)}:{String(seconds()%60).padStart(2,"0")}</small>
      </Show>
    </Show>
  </div>;
}
