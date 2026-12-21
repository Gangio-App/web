import {
  type JSXElement,
  Accessor,
  createContext,
  createEffect,
  on,
  onCleanup,
  useContext,
} from "solid-js";

import type { Client, User } from "stoat.js";

import { useModals } from "@revolt/modal";
import { State } from "@revolt/state";

import { State as LifecycleState } from "./Controller";

import {
  fetchChangelogPosts,
  refreshFrames,
  refreshNameplates,
  refreshProfileFrames,
  refreshProfileEffects,
  refreshBoosters,
  refreshNames,
  refreshBoosts,
  refreshTags,
  refreshOfficialMessages,
  refreshSlowmode,
} from "@revolt/common/lib/gangio";
import { toChangelogPost } from "@revolt/modal/modals/Changelog";
import ClientController from "./Controller";

export type { default as ClientController } from "./Controller";

const clientContext = createContext(null! as ClientController);

/**
 * Mount the modal controller
 */
export function ClientContext(props: { state: State; children: JSXElement }) {
  const { openModal } = useModals();

  // eslint-disable-next-line solid/reactivity
  const controller = new ClientController(props.state);
  onCleanup(() => controller.dispose());

  // Once connected: load official inbox messages and show the newest
  // "What's new" post (published from the admin panel) once per user.
  let welcomeDone = false;
  let inboxTimer: ReturnType<typeof setInterval> | undefined;
  onCleanup(() => clearInterval(inboxTimer));
  createEffect(() => {
    if (controller.lifecycle.state() !== LifecycleState.Connected) return;
    if (welcomeDone) return;
    welcomeDone = true;

    const token = props.state.auth.getSession()?.token;
    refreshOfficialMessages(token);
    refreshFrames();
    refreshNameplates();
    refreshProfileFrames();
    refreshProfileEffects();
    refreshNames();
    refreshBoosts();
    refreshTags();
    refreshBoosters();
    refreshSlowmode();
    inboxTimer = setInterval(() => {
      refreshOfficialMessages(props.state.auth.getSession()?.token);
      refreshFrames();
      refreshNameplates();
      refreshProfileFrames();
      refreshProfileEffects();
      refreshNames();
      refreshBoosts();
      refreshTags();
      refreshBoosters();
      refreshSlowmode();
    }, 2 * 60_000);

    fetchChangelogPosts().then((remote) => {
      const index = remote.findIndex((post) => post.popup);
      if (index === -1) return;
      const key = "gangio:changelog_seen";
      if (localStorage.getItem(key) === remote[index].id) return;
      localStorage.setItem(key, remote[index].id);
      openModal({
        type: "changelog",
        initial: index,
        posts: remote.map(toChangelogPost),
      });
    });
  });

  createEffect(
    on(
      () => controller.lifecycle.policyAttentionRequired(),
      (attentionRequired) => {
        if (typeof attentionRequired !== "undefined") {
          const [changes, acknowledge] = attentionRequired;

          openModal({
            type: "policy_change",
            changes,
            acknowledge,
          });
        }
      },
    ),
  );

  return (
    <clientContext.Provider value={controller}>
      {props.children}
    </clientContext.Provider>
  );
}

/**
 * Get various lifecycle objects
 * @returns Lifecycle information
 */
export function useClientLifecycle() {
  const { login, logout, selectUsername, lifecycle, isLoggedIn, isError } =
    useContext(clientContext);

  return {
    login,
    logout,
    selectUsername,
    lifecycle,
    isLoggedIn,
    isError,
  };
}

/**
 * Get the currently active client if one is available
 * @returns Client
 */
export function useClient(): Accessor<Client> {
  const controller = useContext(clientContext);
  return () => controller.getCurrentClient()!;
}

/**
 * Get the currently logged in user
 * @returns User
 */
export function useUser(): Accessor<User | undefined> {
  const controller = useContext(clientContext);
  return () => controller.getCurrentClient()!.user;
}

/**
 * Plain API client with no authentication
 * @returns API Client
 */
export function useApi() {
  return useContext(clientContext).api;
}

export const IS_DEV = import.meta.env.DEV;
