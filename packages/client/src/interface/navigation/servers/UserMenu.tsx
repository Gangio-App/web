import { useFloating } from "solid-floating-ui";
import {
  Accessor,
  For,
  Show,
  createEffect,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";
import { Portal } from "solid-js/web";
import { Motion, Presence } from "solid-motionone";

import { autoUpdate, offset, shift } from "@floating-ui/dom";
import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { API } from "stoat.js";
import { styled } from "styled-system/jsx";

import { useClient, useUser } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Avatar, UserStatus, iconSize } from "@revolt/ui";

import MdContactPage from "@material-design-icons/svg/outlined/contact_page.svg?component-solid";
import MdClose from "@material-design-icons/svg/outlined/close.svg?component-solid";
import MdEditNote from "@material-design-icons/svg/outlined/edit_note.svg?component-solid";

interface Props {
  anchor: Accessor<HTMLDivElement | undefined>;
}

/**
 * User menu attached to the server list
 */
export function UserMenu(props: Props) {
  const { t } = useLingui();
  const { openModal } = useModals();
  const client = useClient();
  const user = useUser();
  const state = useState();

  const [show, setShow] = createSignal(false);
  const [ref, setRef] = createSignal<HTMLDivElement>();

  const position = useFloating(() => props.anchor(), ref, {
    placement: "right-start",
    whileElementsMounted: autoUpdate,
    middleware: [offset(5), shift()],
  });

  function toggle() {
    setShow((v) => !v);
  }

  function close() {
    setShow(false);
  }

  onMount(() => document.addEventListener("mousedown", close));
  onCleanup(() => document.removeEventListener("mousedown", close));

  createEffect(
    on(
      () => props.anchor(),
      (anchor) => {
        if (anchor) {
          anchor.addEventListener("click", toggle);
          onCleanup(() => anchor.removeEventListener("click", toggle));
        }
      },
    ),
  );

  const setPresence = (
    presence: (API.DataEditUser["status"] & {})["presence"],
  ) => user()?.edit({ status: { presence } });

  const presences: {
    id: "Online" | "Idle" | "Focus" | "Busy" | "Invisible";
    label: () => string;
    hint?: () => string;
  }[] = [
    { id: "Online", label: () => t`Online` },
    { id: "Idle", label: () => t`Idle` },
    { id: "Focus", label: () => t`Focus`, hint: () => t`Only mentions will notify you` },
    { id: "Busy", label: () => t`Do Not Disturb`, hint: () => t`You will not receive any notifications` },
    { id: "Invisible", label: () => t`Invisible`, hint: () => t`You'll appear offline` },
  ];

  function copyId() {
    navigator.clipboard.writeText(user()!.id);
  }

  return (
    <Portal mount={document.getElementById("floating")!}>
      <Presence>
        <Show when={show()}>
          <Motion
            ref={setRef}
            style={{
              position: position.strategy,
              top: `${position.y ?? 0}px`,
              left: `${position.x ?? 0}px`,
            }}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.18, easing: [0.34, 1.4, 0.64, 1] }}
          >
            <Card onMouseDown={(e) => e.stopImmediatePropagation()}>
              <button class="me" onClick={() => (close(), openModal({ type: "settings", config: "user" }))}>
                <Avatar
                  size={36}
                  fallback={user()?.username}
                  src={user()?.animatedAvatarURL}
                  holepunch="bottom-right"
                  overlay={<UserStatus.Graphic status={user()?.presence} userId={user()?.id} />}
                />
                <span class="who">
                  <strong>{user()?.displayName}</strong>
                  <small>
                    {user()?.username}#{user()?.discriminator}
                  </small>
                </span>
              </button>

              <button
                class="status"
                onClick={() => (close(), openModal({ type: "custom_status", client: client() }))}
              >
                <MdEditNote {...iconSize(18)} />
                <span class="text">{user()?.status?.text || t`Set a custom status`}</span>
                <Show when={user()?.status?.text}>
                  <span
                    class="x"
                    role="button"
                    aria-label={t`Clear status`}
                    use:floating={{ tooltip: { placement: "top", content: t`Clear status` } }}
                    onClick={(e) => {
                      e.stopPropagation();
                      user()?.edit({ remove: ["StatusText"] });
                    }}
                  >
                    <MdClose {...iconSize(16)} />
                  </span>
                </Show>
              </button>

              <div class="sep" />

              <For each={presences}>
                {(p) => (
                  <button
                    class="item"
                    data-on={user()?.status?.presence === p.id ? "" : undefined}
                    onClick={() => (setPresence(p.id), close())}
                  >
                    <span class="dot">
                      <UserStatus size="10" status={p.id} />
                    </span>
                    <span class="col">
                      <span>{p.label()}</span>
                      <Show when={p.hint}>
                        <small>{p.hint!()}</small>
                      </Show>
                    </span>
                  </button>
                )}
              </For>

              <Show when={state.settings.getValue("advanced:copy_id")}>
                <div class="sep" />
                <button class="item" onClick={() => (copyId(), close())}>
                  <span class="dot">
                    <MdContactPage {...iconSize(16)} />
                  </span>
                  <span class="col">
                    <span>
                      <Trans>Copy user ID</Trans>
                    </span>
                  </span>
                </button>
              </Show>
            </Card>
          </Motion>
        </Show>
      </Presence>
    </Portal>
  );
}

const Card = styled("div", {
  base: {
    width: "260px",
    display: "flex",
    flexDirection: "column",
    gap: "1px",
    padding: "6px",
    borderRadius: "10px",
    userSelect: "none",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-lowest, var(--md-sys-color-surface-container))",
    boxShadow:
      "0 8px 24px rgba(0, 0, 0, 0.35), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    transformOrigin: "top left",

    "& button": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      width: "100%",
      border: "none",
      borderRadius: "6px",
      cursor: "pointer",
      font: "inherit",
      textAlign: "start",
      color: "var(--md-sys-color-on-surface-variant)",
      fill: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background 0.08s, color 0.08s",
      _hover: {
        color: "var(--md-sys-color-on-surface)",
        fill: "var(--md-sys-color-on-surface)",
        background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      },
    },
    "& .me": { padding: "8px" },
    "& .who": { display: "flex", flexDirection: "column", minWidth: 0 },
    "& .who strong": {
      fontSize: "15px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .who small": { fontSize: "12px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .status": {
      minHeight: "36px",
      padding: "6px 8px",
      marginTop: "2px",
      background: "var(--md-sys-color-surface-container-high)",
      fontSize: "13.5px",
    },
    "& .status .text": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& .status .x": {
      display: "grid",
      placeItems: "center",
      width: "22px",
      height: "22px",
      borderRadius: "50%",
      opacity: 0.7,
      _hover: { opacity: 1, background: "color-mix(in srgb, var(--md-sys-color-on-surface) 12%, transparent)" },
    },
    "& .sep": {
      height: "1px",
      margin: "5px 6px",
      background: "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    },
    "& .item": { minHeight: "34px", padding: "6px 8px", fontSize: "14px", fontWeight: 500 },
    "& .item[data-on]": { color: "var(--md-sys-color-on-surface)" },
    "& .dot": { display: "grid", placeItems: "center", width: "18px", flexShrink: 0 },
    "& .col": { display: "flex", flexDirection: "column", gap: "1px", minWidth: 0 },
    "& .col small": { fontSize: "12px", fontWeight: 400, lineHeight: 1.3, color: "var(--md-sys-color-outline)" },
  },
});
