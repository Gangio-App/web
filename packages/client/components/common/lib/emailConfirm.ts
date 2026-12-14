import { createSignal } from "solid-js";

/**
 * Email confirmation with a 6-digit code (admin-panel /api/verify/public/*).
 *
 * New accounts can use Gangio right away; until the code is entered some
 * features stay locked: creating communities, editing the profile and talking
 * in communities. Accounts made before this count as confirmed.
 */

type Status = { confirmed: boolean; email: string | null };

const [status, setStatus] = createSignal<Status>({ confirmed: true, email: null });

/** False only while the signed-in account still has to enter its code */
export const emailConfirmed = () => status().confirmed;
/** Masked address the code goes to (a•••@example.com) */
export const confirmEmailAddress = () => status().email;

async function call<T>(path: string, body: Record<string, unknown>) {
  const res = await fetch(`/api/verify/public/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? "Request failed"), { retryIn: data.retry_in as number | undefined });
  return data as T;
}

export async function refreshEmailConfirm(token: string | undefined) {
  if (!token) return;
  try {
    setStatus(await call<Status>("status", { token }));
  } catch {
    // server without the feature: treat as confirmed
  }
}

/** Email a new code; resolves with seconds until another can be sent */
export async function sendEmailCode(token: string | undefined) {
  const data = await call<{ retry_in?: number; confirmed?: boolean }>("send", { token });
  if (data.confirmed) setStatus((s) => ({ ...s, confirmed: true }));
  return data.retry_in ?? 60;
}

export async function confirmEmailCode(token: string | undefined, code: string) {
  await call<{ confirmed: boolean }>("confirm", { token, code });
  setStatus((s) => ({ ...s, confirmed: true }));
}
