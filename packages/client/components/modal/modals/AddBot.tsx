import { createFormControl, createFormGroup } from "solid-forms";
import { useBotScopes } from "@revolt/common/lib/botScopes";
import { isThread } from "@revolt/common/lib/threads";
import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Server } from "stoat.js";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";
import { decodeTime } from "ulid";

import { useClient } from "@revolt/client";
import { Markdown } from "@revolt/markdown";
import {
  Avatar,
  Column,
  Dialog,
  DialogProps,
  Form2,
  Ripple,
  Text,
  TextField,
  Time,
} from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * Modal to join a server
 */
export function AddBotModal(props: DialogProps & Modals & { type: "add_bot" }) {
  const { t } = useLingui();
  const { BOT_DATA_ACCESS_SCOPES, findBotDataAccess, findBotPermission } = useBotScopes();
  const client = useClient();
  const { showError } = useModals();

  const [filter, setFilter] = createSignal("");

  const filterLowercase = createMemo(() => filter().toLowerCase());

  /** Permissions the bot asks for, in catalog order */
  const requestedPermissions = createMemo(() =>
    props.invite.permissions
      .map((key) => findBotPermission(key))
      .filter((scope) => scope !== undefined),
  );

  /** Data the bot asks to read, in catalog order */
  const requestedData = createMemo(() =>
    props.invite.dataAccess
      .map((key) => findBotDataAccess(key))
      .filter((scope) => scope !== undefined),
  );

  const availableGroups = createMemo(() => {
    const instance = client();

    return [
      ...instance.servers
        .filter((server) => server.havePermission("ManageServer"))
        // this won't always work, but we might as well try:
        .filter((server) => !server.getMember(props.invite.id)),
      ...instance.channels
        .filter((channel) => channel.type === "Group" && !isThread(channel))
        .filter((channel) => !channel.recipientIds.has(props.invite.id)),
    ]
      .filter((group) => group.name.toLowerCase().includes(filterLowercase()))
      .toSorted((a, b) => a.name.localeCompare(b.name))
      .map((item) => ({ item, value: item.id }));
  });

  const group = createFormGroup({
    id: createFormControl([] as string[], {
      required: true,
    }),
  });

  async function onSubmit() {
    try {
      const entry = availableGroups().find(
        (entry) => entry.value === group.controls.id.value[0],
      )!;

      if (entry.item instanceof Server) {
        await props.invite.addToServer(entry.item);
      } else {
        await props.invite.addToGroup(entry.item);
      }

      props.onClose();
    } catch (error) {
      showError(error);
    }
  }

  const submit = Form2.useSubmitHandler(group, onSubmit);

  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      actions={[
        { text: <Trans>Cancel</Trans> },
        {
          text: <Trans>Add</Trans>,
          onClick: () => {
            onSubmit(); // doesn't go through submitHandler!
            //             much like other modals don't either
            return false;
          },
          isDisabled: !Form2.canSubmit(group),
        },
      ]}
      isDisabled={group.isPending}
    >
      <form onSubmit={submit}>
        <Column>
          <Column align>
            <Avatar
              size={64}
              src={props.invite.avatar?.originalUrl} // todo: correct URL
              fallback={props.invite.username}
            />
            <Text class="title">{props.invite.username}</Text>
            <Text class="label">
              <Trans>
                Registered since{" "}
                <Time format="calendar" value={decodeTime(props.invite.id)} />
              </Trans>
            </Text>
          </Column>

          <Show when={props.invite.description}>
            <div use:scrollable={{ class: description() }}>
              <Markdown content={props.invite.description} />
              <ProvidedBy>
                <Text class="label" size="small">
                  <Trans>Description provided by {props.invite.username}</Trans>
                </Text>
                <CoverText>
                  <div />
                </CoverText>
              </ProvidedBy>
            </div>
          </Show>

          <Show when={requestedPermissions().length}>
            <ScopeCard>
              <Text class="title">
                <Trans>Requested permissions</Trans>
              </Text>
              <div class="permissions">
                <For each={requestedPermissions()}>
                  {(scope) => (
                    <span class="permission">
                      <Symbol size={16}>check</Symbol>
                      {scope.title}
                    </span>
                  )}
                </For>
              </div>
            </ScopeCard>
          </Show>

          <ScopeCard>
            <Text class="title">
              <Trans>Data access</Trans>
            </Text>
            <Text class="label" size="small">
              <Trans>Once added, this bot can also read:</Trans>
            </Text>
            <For each={requestedData().length ? requestedData() : BOT_DATA_ACCESS_SCOPES}>
              {(scope) => (
                <div class="access">
                  <span class="icon">
                    <Symbol size={20}>{scope.icon}</Symbol>
                  </span>
                  <div class="text">
                    <strong>{scope.title}</strong>
                    <span>{scope.description}</span>
                  </div>
                </div>
              )}
            </For>
            <Text class="label" size="small">
              <Show
                when={props.invite.privacyPolicyUrl}
                fallback={<Trans>Its developer has not shared a privacy policy.</Trans>}
              >
                <a
                  href={props.invite.privacyPolicyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Trans>Privacy policy</Trans>
                </a>
              </Show>
            </Text>
          </ScopeCard>

          <TextField
            value={filter()}
            variant="filled"
            placeholder={t`Search for groups...`}
            onKeyUp={(e) => setFilter(e.currentTarget.value)}
          />

          <Form2.VirtualSelect
            control={group.controls.id}
            items={availableGroups()}
            selectHeight="240px"
          >
            {(item, selected) => (
              <Item selected={selected}>
                <Ripple />
                <Avatar
                  src={item.animatedIconURL}
                  fallback={item.name}
                  size={24}
                  shape={item instanceof Server ? "circle" : "rounded-square"}
                />{" "}
                <span>{item.name}</span>
              </Item>
            )}
          </Form2.VirtualSelect>

          <Column gap="sm" align>
            <Text class="label" size="small">
              <Trans>Bots are not verified by Gangio.</Trans>
            </Text>
            <Text class="label" size="small">
              <Trans>
                Adding a bot gives it no permissions. A server admin must give it a role.
              </Trans>
            </Text>
          </Column>
        </Column>
      </form>
    </Dialog>
  );
}

const description = cva({
  base: {
    position: "relative",
    maxHeight: "120px",
    padding: "var(--gap-md)",
    borderRadius: "var(--borderRadius-lg)",
    color: "var(--md-sys-color-on-secondary-container)",
    background: "var(--md-sys-color-secondary-container)",
  },
});

const ProvidedBy = styled("div", {
  base: {
    bottom: 0,
    position: "sticky",
    background: "var(--md-sys-color-secondary-container)",
  },
});

const ScopeCard = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "14px 16px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    "& .title": {
      color: "var(--md-sys-color-on-surface)",
      fontSize: "14px",
      fontWeight: 700,
    },
    "& .permissions": {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
      gap: "8px 12px",
    },
    "& .permission": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "13px",
      color: "var(--md-sys-color-on-surface)",
    },
    "& .permission svg": {
      flexShrink: 0,
      color: "var(--md-sys-color-primary)",
    },
    "& .access": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
    },
    "& .access .icon": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      borderRadius: "50%",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .access .text": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
    "& .access .text strong": {
      fontSize: "13px",
      color: "var(--md-sys-color-on-surface)",
    },
    "& .access .text span": {
      fontSize: "12px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& a": {
      color: "var(--md-sys-color-primary)",
      fontWeight: 700,
      textDecoration: "none",
    },
  },
});

const CoverText = styled("div", {
  base: {
    position: "relative",

    "& *": {
      top: 0,
      width: "100%",
      position: "absolute",
      height: "var(--gap-md)",
      background: "var(--md-sys-color-secondary-container)",
    },
  },
});

const Item = styled("div", {
  base: {
    height: "40px",
    display: "flex",
    position: "relative",
    alignItems: "center",
    gap: "var(--gap-md)",
    padding: "var(--gap-md)",
    borderRadius: "var(--borderRadius-sm)",
  },
  variants: {
    selected: {
      true: {
        color: "var(--md-sys-color-on-primary)",
        background: "var(--md-sys-color-primary)",
      },
    },
  },
});
