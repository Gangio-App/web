import { createEffect, createSignal, onCleanup, Show } from "solid-js";
import { useClientLifecycle } from "@revolt/client";
import { useState } from "@revolt/state";
import "./policyNotice.css";

type Update = { version: string; summary: string; published: string };

export function PolicyNotice() {
  const state = useState();
  const { logout } = useClientLifecycle();
  const [notice, setNotice] = createSignal<Update>();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal(false);

  createEffect(() => {
    const token = state.auth.getSession()?.token;
    setNotice(undefined);
    if (!token) return;
    let disposed = false;
    let loading = false;
    async function refresh(version?: string) {
      if (loading || disposed) return;
      loading = true;
      if (version) setBusy(true);
      try {
        const response = await fetch("/api/changelog/public/policy", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, version }),
          cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const result: { pending: Update | null } = await response.json();
        if (!disposed) {
          setNotice(result.pending ?? undefined);
          setError(false);
        }
      } catch {
        if (version && !disposed) setError(true);
      } finally {
        loading = false;
        if (!disposed) setBusy(false);
      }
    }
    const check = () => { if (!document.hidden) void refresh(); };
    agree = version => void refresh(version);
    check();
    const timer = setInterval(check, 300000);
    document.addEventListener("visibilitychange", check);
    onCleanup(() => {
      disposed = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    });
  });
  let agree: (version: string) => void;
  return (
    <Show when={notice()}>{entry => (
      <dialog class="policy-update" aria-labelledby="policy-heading"
        ref={el => queueMicrotask(() => { if (el.isConnected && !el.open) el.showModal(); })}
        onCancel={event => event.preventDefault()}>
        <header class="policy-intro">
          <small>Gangio · {entry().version}</small>
          <img src="/policy-art.svg" alt="" width="110" height="76" />
        </header>
        <h2 id="policy-heading">Updates to our Terms and policies</h2>
        <p>{entry().summary}</p>
        <div class="policy-links">
          <a target="_blank" rel="noopener" href="/terms">Terms of Service</a>
          <a target="_blank" rel="noopener" href="/paid-services">Paid Services Terms</a>
          <a target="_blank" rel="noopener" href="/privacy">Privacy Policy</a>
          <a target="_blank" rel="noopener" href="/guidelines">Community Guidelines</a>
        </div>
        <p>By selecting Agree, you agree to the Terms of Service and acknowledge the Privacy Policy.</p>
        <Show when={error()}><p role="alert">Your agreement couldn’t be saved. Please try again.</p></Show>
        <div class="policy-actions">
          <button type="button" disabled={busy()} onClick={() => logout()}>Log out</button>
          <button type="button" disabled={busy()} onClick={() => agree(entry().version)}>{busy() ? "Saving…" : "Agree"}</button>
        </div>
      </dialog>
    )}</Show>
  );
}
