import { For, Show, createEffect, createUniqueId, on } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import { profileConnections, type LinkedProfile } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import "./profileConnections.css";

function Account(props: { link: LinkedProfile; expanded?: boolean }) {
  const { t } = useLingui();
  const logo = () => props.link.provider === "Kick" ? "/kick.svg"
    : "/assets/socials/" + props.link.provider.toLowerCase() + ".svg";
  const label = () => props.link.provider + " · " + props.link.name + " · " + t`Verified`;
  return (
    <a class="linked-account" href={props.link.url} target="_blank" rel="noopener noreferrer"
      aria-label={label()} use:floating={props.expanded ? {} : {tooltip:{content:label(), placement:"top"}}}>
      <img src={logo()} width="21" height="21" alt="" />
      <Show when={props.expanded}>
        <span><strong>{props.link.provider}</strong><small>{props.link.name}</small></span>
      </Show>

    </a>
  );
}

export function ProfileConnections(props: { userId: string; activityLoaded: boolean }) {
  const { t } = useLingui();
  const state = useState();
  const title = createUniqueId();
  let dialog!: HTMLDialogElement;
  const query = useQuery(() => ({
    queryKey: ["profile-connections", state.auth.getSession()?.userId, props.userId],
    queryFn: () => profileConnections(state.auth.getSession()?.token, props.userId),
    gcTime: 0, retry: false,
  }));
  // Show cached identities immediately. The first activity fetch can populate older links.
  createEffect(on(() => props.activityLoaded, loaded => {
    if (loaded) void query.refetch();
  }, { defer: true }));
  const accounts = () => query.data?.connections ?? [];
  return (
    <Show when={accounts().length}>
      <section class="profile-connections" aria-label={t`Connections`}>
        <h3>{t`Connections`}</h3>
        <div class="linked-row">
          <For each={accounts().slice(0,5)}>{link => <Account link={link} />}</For>
          <Show when={accounts().length > 5}>
            <button type="button" aria-label={t`Connections`} aria-haspopup="dialog"
              onClick={() => dialog.showModal()}><Symbol size={19}>add</Symbol></button>
            <dialog ref={dialog} aria-labelledby={title} onKeyDown={e=>e.stopPropagation()}
              onClick={e=>{ e.stopPropagation(); if(e.target === dialog) dialog.close(); }}>
              <div>
                <header><strong id={title}>{t`Connections`}</strong>
                  <button type="button" aria-label={t`Close`} onClick={()=>dialog.close()}><Symbol size={20}>close</Symbol></button>
                </header>
                <For each={accounts()}>{link => <Account link={link} expanded />}</For>
              </div>
            </dialog>
          </Show>
        </div>
      </section>
    </Show>
  );
}
