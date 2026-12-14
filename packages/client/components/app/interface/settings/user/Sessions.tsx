import {
  BiLogosAndroid,
  BiLogosApple,
  BiLogosWindows,
  BiRegularQuestionMark,
} from "solid-icons/bi";
import { FaBrandsLinux } from "solid-icons/fa";
import { For, Match, Show, Switch, createMemo, onMount } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { Session } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { CircularProgress, Column, Time } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { EmptyNote, IconAction, ListItem } from "../_layout/Fields";
import { RowButton, SettingsCard } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

/**
 * Devices you're logged in on
 */
export function Sessions() {
  const client = useClient();
  const { openModal } = useModals();
  onMount(() => client().sessions.fetch());

  const current = () => client().sessions.get(client().sessionId!);
  const others = createMemo(() =>
    client()
      .sessions.filter((session) => !session.current)
      .sort((a, b) => +b.createdAt - +a.createdAt),
  );

  return (
    <Switch fallback={<CircularProgress />}>
      <Match when={client().sessions.size()}>
        <Column gap="lg">
          <SettingsSection id="current" title={<Trans>This device</Trans>}>
            <SettingsCard>
              <ListItem
                media={<DeviceIcon session={current()} current />}
                title={<Name>{brandSessionName(current()?.name)}</Name>}
                subtitle={
                  <Online>
                    <i />
                    <Trans>Active now</Trans>
                  </Online>
                }
                actions={
                  <IconAction
                    type="button"
                    title="Rename"
                    onClick={() => current() && openModal({ type: "rename_session", session: current()! })}
                  >
                    <Symbol size={18}>edit</Symbol>
                  </IconAction>
                }
              />
            </SettingsCard>
          </SettingsSection>

          <SettingsSection
            id="others"
            title={<Trans>Other devices</Trans>}
            description={<Trans>Don't recognise one? Log it out and change your password.</Trans>}
          >
            <Show when={others().length}>
              <div>
                <RowButton
                  type="button"
                  data-kind="danger"
                  onClick={() => openModal({ type: "sign_out_sessions", client: client() })}
                >
                  <Symbol size={18}>logout</Symbol>
                  <Trans>Log out all other devices</Trans>
                </RowButton>
              </div>
            </Show>
            <SettingsCard>
              <Show
                when={others().length}
                fallback={<EmptyNote icon="devices" title={<Trans>No other devices</Trans>} text={<Trans>You're only logged in here.</Trans>} />}
              >
                <For each={others()}>
                  {(session) => (
                    <ListItem
                      media={<DeviceIcon session={session} />}
                      title={<Name>{brandSessionName(session.name)}</Name>}
                      subtitle={
                        <Trans>
                          Signed in <Time value={session.createdAt} format="relative" />
                        </Trans>
                      }
                      actions={
                        <>
                          <IconAction type="button" title="Rename" onClick={() => openModal({ type: "rename_session", session })}>
                            <Symbol size={18}>edit</Symbol>
                          </IconAction>
                          <IconAction type="button" title="Log out" data-danger onClick={() => session.delete()}>
                            <Symbol size={18}>logout</Symbol>
                          </IconAction>
                        </>
                      }
                    />
                  )}
                </For>
              </Show>
            </SettingsCard>
          </SettingsSection>
        </Column>
      </Match>
    </Switch>
  );
}

function brandSessionName(name?: string) {
  if (!name) return name;
  return name.replace(/^stoat\b/i, "Gangio");
}

const Name = styled("span", { base: { textTransform: "capitalize" } });

const Online = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    color: "#10b981",
    fontWeight: 700,
    "& i": { width: "8px", height: "8px", borderRadius: "50%", background: "#10b981" },
  },
});

function DeviceIcon(props: { session?: Session; current?: boolean }) {
  return (
    <IconBox data-current={props.current ? "" : undefined}>
      <SessionIcon session={props.session} />
    </IconBox>
  );
}

const IconBox = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "44px",
    height: "44px",
    borderRadius: "12px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-high)",
    "&[data-current]": {
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
  },
});

/**
 * Show icon for session
 */
function SessionIcon(props: { session?: Session }) {
  return (
    <Switch fallback={<BiRegularQuestionMark size={22} />}>
      <Match when={/linux/i.test(props.session?.name ?? "")}>
        <FaBrandsLinux size={22} />
      </Match>
      <Match when={/windows/i.test(props.session?.name ?? "")}>
        <BiLogosWindows size={22} />
      </Match>
      <Match when={/android/i.test(props.session?.name ?? "")}>
        <BiLogosAndroid size={22} />
      </Match>
      <Match when={/mac.*os|i(Pad)?os/i.test(props.session?.name ?? "")}>
        <BiLogosApple size={22} />
      </Match>
    </Switch>
  );
}
