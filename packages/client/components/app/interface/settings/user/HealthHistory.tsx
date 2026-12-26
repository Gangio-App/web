import { For, Show, createSignal, createResource, onCleanup, onMount } from "solid-js";
import { Portal } from "solid-js/web";
import { useLingui } from "@lingui-solid/solid/macro";
import { useState } from "@revolt/state";
import { useClientLifecycle } from "@revolt/client";
import { healthHistory, appealHealth, type HealthCase } from "@revolt/common/lib/gangio";
import "./accountHealth.css";

const open = (c: HealthCase) => !c.closedAt && (!c.expiresAt || Date.parse(c.expiresAt) > Date.now());

export function useCases() {
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  const [data, { refetch }] = createResource(token, async key =>
    healthHistory(key).then(r => r.history).catch(() => null));
  const refresh = () => void refetch();
  const timer = setInterval(refresh, 60000);
  onCleanup(() => clearInterval(timer));
  const rank = () => Math.max(0, ...(data() || []).filter(open).map(c => c.level));
  return { data, rank, refresh, token };
}

export function History(props: { cases: ReturnType<typeof useCases> }) {
  const { t } = useLingui();
  const labels = (): Record<string,string> => ({
    friends: t`Friend requests`, dms: t`Non-friend DMs`, invites: t`Creating invites`,
    servers: t`Creating servers`, stream: t`Screen sharing`, messages: t`Sending messages`,
    pending: t`Appeal pending`, accepted: t`Appeal accepted`, rejected: t`Appeal rejected`,
    lifted: t`Lifted`, expired: t`Expired`, Spam: t`Spam`, Harassment: t`Harassment`,
    Safety: t`Safety`, Impersonation: t`Impersonation`, Other: t`Other`,
  });
  const levels = () => [t`Warning`,t`Limited`,t`Very limited`,t`At risk`,t`Suspended`];
  return <section class="health-history">
    <strong>{t`Case history`}</strong>
    <Show when={props.cases.data()} fallback={<span>{props.cases.data.loading ? t`Loading…` : t`Unavailable`}</span>}>
      <For each={props.cases.data()} fallback={<p>{t`No cases on record.`}</p>}>{c => {
        const [busy, setBusy] = createSignal(false);
        const [failed, setFailed] = createSignal(false);
        return <article>
          <strong>{levels()[c.level]} · {labels()[c.category]}</strong>
          <small>{new Date(c.createdAt).toLocaleString()} · {open(c) ? c.expiresAt ? t`Ends` + " " + new Date(c.expiresAt).toLocaleString() : t`Until lifted` : labels()[c.outcome || "expired"]}</small>
          <p>{c.reason}</p>
          <Show when={c.restrictions.length}><p>{t`Restricted actions`} · {c.restrictions.map(r => labels()[r]).join(", ")}</p></Show>
          <Show when={c.appeal}>{a => <p>{labels()[a().state]}<br/>{a().response}</p>}</Show>
          <Show when={open(c) && !c.appeal}>
            <details><summary>{t`Appeal this decision`}</summary>
              <form onSubmit={async e => {
                e.preventDefault();
                const text = String(new FormData(e.currentTarget).get("reason") || "").trim();
                if (!text || busy()) return;
                setBusy(true);
                try { await appealHealth(props.cases.token(), c._id, text); props.cases.refresh(); }
                catch { setFailed(true); setBusy(false); }
              }}>
                <textarea required maxLength={1200} name="reason" placeholder={t`Tell us why we should review this decision.`} />
                <button disabled={busy()}>{t`Submit appeal`}</button>
                <Show when={failed()}>{t`Could not submit appeal. Try again.`}</Show>
              </form>
            </details>
          </Show>
        </article>;
      }}</For>
    </Show>
  </section>;
}

export function SafetyNotice() {
  const state = useState();
  const { t } = useLingui();
  const { logout } = useClientLifecycle();
  const [notice, setNotice] = createSignal<HealthCase>();
  const token = () => state.auth.getSession()?.token;
  const key = (c: HealthCase) => "safety:" + c._id + ":" + c.updatedAt;
  async function check() {
    const current = token();
    if (!current || document.hidden) return;
    try {
      const { history } = await healthHistory(current, true);
      if (token() !== current) return;
      const c = history[0];
      setNotice(c && (c.level === 4 && open(c) || !localStorage.getItem(key(c))) ? c : undefined);
    } catch { /* Retry on focus. */ }
  }
  onMount(() => {
    void check();
    window.addEventListener("focus", check);
    const timer = setInterval(check, 60000);
    onCleanup(() => { clearInterval(timer); window.removeEventListener("focus", check); });
  });
  return <Show when={notice()}>{c => {
    const cases = useCases();
    let dialog!: HTMLDialogElement;
    onMount(() => dialog.showModal());
    const close = () => { localStorage.setItem(key(c()), "1"); setNotice(undefined); };
    return <Portal><dialog ref={dialog} class="safety-notice" onCancel={e => { e.preventDefault(); if (cases.rank() < 4 && !(c().level === 4 && open(c()))) close(); }}>
      <h2>{t`Gangio Safety`}</h2>
      <History cases={cases} />
      <Show when={cases.rank() === 4 || (c().level === 4 && open(c()))} fallback={<button onClick={close}>{t`Close`}</button>}>
        <button onClick={() => logout()}>{t`Log out`}</button>
      </Show>
    </dialog></Portal>;
  }}</Show>;
}
