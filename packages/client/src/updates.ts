import { createSignal } from "solid-js";

import { pendingUpdate } from "./serviceWorkerInterface";

/**
 * One place that knows about updates, for the title bar icon, the pill on the
 * website and the desktop settings.
 *
 * "app" is a new desktop version (needs a restart), "web" a new build of the
 * web client (needs a reload).
 */

export type AppUpdateStatus = "none" | "checking" | "downloading" | "ready";
export type AppUpdate = {
  status: AppUpdateStatus;
  /** the version that is waiting, once it is ready */
  version?: string;
  /** when the last check finished (ms) */
  checkedAt?: number;
  /** the last check didn't get through */
  failed?: boolean;
};

type UpdateBridge = {
  get(): Promise<AppUpdate>;
  check(): void;
  onChange(callback: (update: AppUpdate) => void): () => void;
};
type NativeUpdates = {
  updates?: UpdateBridge;
  restartToUpdate?(): void;
  onUpdateAvailable?(callback: () => void): void;
  onUpdateReady?(callback: () => void): void;
};
const native = () => window.native as unknown as NativeUpdates | undefined;

const [appUpdate, setAppUpdate] = createSignal<AppUpdate>({ status: "none" });
export { appUpdate };

/** Label of a newer web build the server has, e.g. "0.5.0 · build 120" */
export const [webBuild, setWebBuild] = createSignal<string>();

if (native()?.updates) {
  native()!.updates!.onChange(setAppUpdate);
  native()!.updates!.get().then(setAppUpdate).catch(() => {});
} else {
  // desktop versions before 1.7.3
  native()?.onUpdateAvailable?.(() => setAppUpdate({ status: "downloading" }));
  native()?.onUpdateReady?.(() => setAppUpdate({ status: "ready" }));
}

/** Whether this desktop version can look for updates when asked */
export const canCheckForUpdates = () => !!native()?.updates;
export const checkForAppUpdate = () => native()?.updates?.check();

/** The update that can be applied right now, if any */
export const readyUpdate = (): { kind: "app" | "web"; version?: string } | undefined =>
  appUpdate().status === "ready"
    ? { kind: "app", version: appUpdate().version }
    : webBuild() !== undefined || pendingUpdate()
      ? { kind: "web", version: webBuild() || undefined }
      : undefined;

/** Gangio's own title bar is showing, and with it the update icon */
export const hasTitlebar = () => !!window.native && !!window.desktopConfig?.get().customFrame;

/**
 * Throw away the service worker and its caches, then load the page fresh:
 * what Ctrl+Shift+R does, from a button.
 */
export async function hardReload() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
    await Promise.all(regs.map((r) => r.unregister()));
    if ("caches" in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
  } catch {
    // reload anyway
  }
  location.reload();
}

export function applyUpdate() {
  if (readyUpdate()?.kind === "app") native()?.restartToUpdate?.();
  else void hardReload();
}
