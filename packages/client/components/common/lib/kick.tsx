import { TextInput } from "@revolt/app/interface/settings/_layout/Fields";
import { RowButton } from "@revolt/app/interface/settings/_layout/Rows";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { Show, createSignal, onCleanup } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";

export const kickBase = "/api/social/public/kick";
export async function kickPost(path: string, body: Record<string, unknown>) {
  const result = await fetch(kickBase + path, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  const data = await result.json().catch(() => null);
  if (!result.ok || !data) throw new Error(data?.error || "failed");
  return data;
}

const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/, "");

export function useKick(mode: "login" | "link", token: () => string | undefined,
  done: (data: { name: string; session: { _id: string; token: string; userId: string } }) => void) {
  const { t } = useLingui();
  const [problem, setProblem] = createSignal("");
  const [waiting, setWaiting] = createSignal(false);
  const [code, setCode] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  let channel: BroadcastChannel | undefined, proof = "", timer: number | undefined;
  function cancel() {
    clearTimeout(timer);
    channel?.close();
    channel = undefined;
    proof = "";
    setCode("");
    setWaiting(false);
  }
  onCleanup(cancel);
  function fail(err?: unknown) {
    const reason = err instanceof Error ? err.message : "";
    setProblem(reason === "unlinked" ? t`Sign in to Gangio first and link Kick under Settings → Connections.`
      : reason === "linked" ? t`This account is already linked. Disconnect it first.`
      : reason === "regular" ? t`Use your regular Gangio sign-in for this account.`
      : t`Kick connection failed. Try again.`);
  }
  async function finish(ticket: string) {
    if (busy() || !proof) return;
    if (!ticket) { cancel(); fail(); return; }
    setBusy(true);
    const attempt = proof;
    try {
      const result = await kickPost("/finish", { mode, proof, ticket, token:token() });
      if (attempt === proof) done(result);
    } catch (e) { fail(e); }
    finally { cancel(); setBusy(false); }
  }
  async function start() {
    if (busy()) return;
    cancel();
    setProblem("");
    const popup = window.native ? null : window.open("about:blank", "_blank", "width=560,height=760");
    try {
      proof = encode(crypto.getRandomValues(new Uint8Array(32)));
      const challenge = encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(proof))));
      if (!proof) return;
      const url = location.origin + kickBase + "/start?" + new URLSearchParams({ mode, challenge });
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel("kick-" + challenge);
        channel.onmessage = event => {
          if (typeof event.data !== "string") return;
          channel?.postMessage("received");
          void finish(event.data);
        };
      }
      if (popup) { popup.opener = null; popup.location.replace(url); }
      else if (window.native) window.open(url,"_blank");
      else throw new Error("blocked");
      setWaiting(true);
      timer = window.setTimeout(() => { cancel(); fail(); }, 420000);
    } catch (e) { popup?.close(); cancel(); fail(e); }
  }
  function Feedback() {
    return <>
      <Show when={waiting()}>
        <div style={{display:"grid", gap:"12px", padding:mode === "link" ? "16px" : "4px 0", "min-width":0}}>
          <TextInput type="password" label={t`Kick return code`} aria-label={t`Kick return code`}
            placeholder={t`Paste code`} autocomplete="off" spellcheck={false}
            hint={t`If Kick opens in another browser, paste the return code here.`}
            value={code()} onInput={e=>setCode(e.currentTarget.value.trim())}
            onKeyDown={e=>{
              if (e.key === "Enter") {
                e.preventDefault();
                if (code().length === 43) void finish(code());
              }
            }} />
          <div style={{ display:"flex", gap:"8px", "justify-content":"flex-end", "flex-wrap":"wrap" }}>
            <RowButton type="button" disabled={busy()} onClick={cancel}>{t`Cancel`}</RowButton>
            <RowButton type="button" data-kind="primary" disabled={busy() || code().length!==43} onClick={()=>finish(code())}>
              {t`Continue`}<Symbol size={17}>arrow_forward</Symbol>
            </RowButton>
          </div>
        </div>
      </Show>
      <Show when={problem()}><div role="alert" style={{padding:"10px",color:"var(--md-sys-color-error)"}}>{problem()}</div></Show>
    </>;
  }
  return { start, Feedback, fail, waiting, clear: () => setProblem("") };
}
