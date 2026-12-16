import { For, Show, createMemo, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

import { CreateSheet, FieldLabel, NameField } from "./CreateSheet";

/**
 * Create a new group and optionally add members
 */
export function CreateGroupModal(
  props: DialogProps & Modals & { type: "create_group" },
) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();

  const [name, setName] = createSignal("");
  const [selected, setSelected] = createSignal<string[]>([]);
  const [filter, setFilter] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  const filterLowercase = createMemo(() => filter().trim().toLowerCase());

  const friends = createMemo(() =>
    client()
      .users.filter((user) => user.relationship === "Friend")
      .toSorted((a, b) => a.displayName.localeCompare(b.displayName)),
  );

  const visible = createMemo(() =>
    friends().filter((user) =>
      user.displayName.toLowerCase().includes(filterLowercase()),
    ),
  );

  const toggle = (id: string) =>
    setSelected((list) =>
      list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
    );

  async function onSubmit() {
    if (!name().trim() || busy()) return;
    setBusy(true);
    try {
      await props.client.channels.createGroup(name().trim(), selected());
      props.onClose();
    } catch (err) {
      showError(err);
    } finally {
      setBusy(false);
    }
  }

  let input!: HTMLInputElement;
  onMount(() => setTimeout(() => input?.focus(), 50));

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={24}>
      <CreateSheet
        icon="group"
        title={<Trans>Create a new group</Trans>}
        subtitle={<Trans>Give it a name and pick who joins</Trans>}
        submitText={<Trans>Create</Trans>}
        canSubmit={!!name().trim()}
        busy={busy()}
        onCancel={props.onClose}
        onSubmit={onSubmit}
      >
        <div>
          <FieldLabel>
            <Trans>Group name</Trans>
          </FieldLabel>
          <NameField>
            <Symbol size={20}>edit</Symbol>
            <input
              ref={input}
              value={name()}
              maxLength={64}
              placeholder={t`Weekend crew`}
              onInput={(event) => setName(event.currentTarget.value)}
            />
            <span class="count">{64 - name().length}</span>
          </NameField>
        </div>

        <div>
          <FieldLabel>
            <Trans>Members</Trans>
            <Show when={selected().length}>
              {" · "}
              {t`${selected().length} selected`}
            </Show>
          </FieldLabel>
          <SearchField>
            <Symbol size={18}>search</Symbol>
            <input
              value={filter()}
              placeholder={t`Search friends`}
              onInput={(event) => setFilter(event.currentTarget.value)}
            />
            <Show when={filter()}>
              <button type="button" aria-label={t`Clear`} onClick={() => setFilter("")}>
                <Symbol size={16}>close</Symbol>
              </button>
            </Show>
          </SearchField>
          <Show
            when={visible().length}
            fallback={
              <Empty>
                <Symbol size={22}>person_search</Symbol>
                <span>
                  <Show
                    when={friends().length}
                    fallback={<Trans>Add some friends first, then make a group.</Trans>}
                  >
                    <Trans>No friends match that search.</Trans>
                  </Show>
                </span>
              </Empty>
            }
          >
            <People>
              <For each={visible()}>
                {(user) => (
                  <Person
                    type="button"
                    data-on={selected().includes(user.id) ? "" : undefined}
                    onClick={() => toggle(user.id)}
                  >
                    <Avatar
                      size={34}
                      src={user.animatedAvatarURL}
                      fallback={user.displayName}
                    />
                    <span class="name">{user.displayName}</span>
                    <span class="tick">
                      <Symbol size={16} fill>
                        check
                      </Symbol>
                    </span>
                  </Person>
                )}
              </For>
            </People>
          </Show>
        </div>
      </CreateSheet>
    </Dialog>
  );
}

const SearchField = styled("label", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "42px",
    marginBottom: "8px",
    padding: "0 12px",
    borderRadius: "12px",
    cursor: "text",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container-highest)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    transition: "box-shadow 0.15s",
    "&:focus-within": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
      "&::placeholder": { color: "var(--md-sys-color-on-surface-variant)", opacity: 0.7 },
    },
    "& button": {
      display: "grid",
      placeItems: "center",
      width: "24px",
      height: "24px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)" },
    },
  },
});

const People = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    maxHeight: "220px",
    overflowY: "auto",
    margin: "0 -6px",
    padding: "0 6px",
  },
});

const Person = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    width: "100%",
    padding: "7px 10px",
    border: "none",
    borderRadius: "12px",
    cursor: "pointer",
    textAlign: "start",
    font: "inherit",
    color: "var(--md-sys-color-on-surface)",
    background: "transparent",
    transition: "background 0.15s",
    _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)" },
    "& .name": {
      flex: 1,
      minWidth: 0,
      fontSize: "14px",
      fontWeight: 600,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .tick": {
      display: "grid",
      placeItems: "center",
      width: "24px",
      height: "24px",
      borderRadius: "50%",
      color: "var(--md-sys-color-outline)",
      boxShadow: "inset 0 0 0 1.5px color-mix(in srgb, var(--md-sys-color-on-surface) 20%, transparent)",
      transition: "background 0.15s, color 0.15s, box-shadow 0.15s",
      "& svg": { opacity: 0, transition: "opacity 0.15s" },
    },
    "&[data-on]": {
      background: "color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent)",
      "& .tick": {
        color: "var(--md-sys-color-on-primary)",
        background: "var(--md-sys-color-primary)",
        boxShadow: "none",
        "& svg": { opacity: 1 },
      },
    },
  },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "24px 12px",
    borderRadius: "14px",
    textAlign: "center",
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container)",
  },
});
