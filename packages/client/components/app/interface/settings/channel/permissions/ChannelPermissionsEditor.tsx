import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import {
  API,
  Channel,
  DEFAULT_PERMISSION_DIRECT_MESSAGE,
  Server,
} from "stoat.js";
import { styled } from "styled-system/jsx";

import { CircularProgress } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { SaveBar } from "../../SaveBar";
import { SearchBox } from "../../_layout/Fields";
import { RowButton, SettingsCard, SettingsRow, Toggle } from "../../_layout/Rows";

type Props =
  | { type: "server_default"; context: Server }
  | { type: "server_role"; context: Server; roleId: string }
  | { type: "channel_default"; context: Channel }
  | { type: "channel_role"; context: Channel; roleId: string }
  | { type: "group"; context: Channel };

type Context = API.Channel["channel_type"] | "Server";

/**
 * Generic editor for any channel permissions
 */
export function ChannelPermissionsEditor(props: Props) {
  const { t } = useLingui();

  const context: Context =
    // eslint-disable-next-line solid/reactivity
    props.context instanceof Server ? "Server" : props.context.type;

  /**
   * Current permission value, normalised to [allow, deny]
   * @returns [allow, deny] BigInts
   */
  function currentValue() {
    switch (props.type) {
      case "server_default":
        return [BigInt(props.context.defaultPermissions), BigInt(0)];
      case "server_role":
        return [
          BigInt(props.context.roles?.get(props.roleId)?.permissions.a || 0),
          BigInt(props.context.roles?.get(props.roleId)?.permissions.d || 0),
        ];
      case "channel_default":
        return [
          BigInt(props.context.defaultPermissions?.a || 0),
          BigInt(props.context.defaultPermissions?.d || 0),
        ];
      case "channel_role":
        return [
          BigInt(props.context.rolePermissions?.[props.roleId]?.a || 0),
          BigInt(props.context.rolePermissions?.[props.roleId]?.d || 0),
        ];
      case "group":
        return [
          BigInt(
            props.context.permissions ?? DEFAULT_PERMISSION_DIRECT_MESSAGE,
          ),
          BigInt(0),
        ];
    }
  }

  /**
   * Current edited values
   */
  const [value, setValue] = createSignal(currentValue());

  /**
   * Whether there is a pending save
   */
  function unsavedChanges() {
    const [a1, a2] = currentValue(),
      [b1, b2] = value();

    return a1 !== b1 || a2 !== b2;
  }

  /**
   * Reset to the current value
   */
  function reset() {
    setValue(currentValue());
  }

  /**
   * Commit changes
   * @todo mutator
   */
  const [saving, setSaving] = createSignal(false);
  const [failed, setFailed] = createSignal(false);

  async function save() {
    setSaving(true);
    setFailed(false);
    try {
      await write();
    } catch (err) {
      console.error(err);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  async function write() {
    switch (props.type) {
      case "server_default":
        await props.context.setPermissions(undefined, Number(value()[0]));
        break;
      case "server_role":
        await props.context.setPermissions(props.roleId, {
          allow: Number(value()[0]),
          deny: Number(value()[1]),
        });
        break;
      case "channel_default":
        await props.context.setPermissions(undefined, {
          allow: Number(value()[0]),
          deny: Number(value()[1]),
        });
        break;
      case "channel_role":
        await props.context.setPermissions(props.roleId, {
          allow: Number(value()[0]),
          deny: Number(value()[1]),
        });
        break;
      case "group":
        await props.context.setPermissions(undefined, Number(value()[0]));
        break;
    }
  }

  const Permissions: {
    heading?: string;
    key: string;
    value: bigint;
    title: string;
    description: Partial<Record<Context | "Any", string>>;
  }[] = [
    {
      heading: t`Admin`,
      key: "ManageChannel",
      value: 1n ** 0n,
      title: t`Manage Channel`,
      description: {
        Group: t`Edit group name and description`,
        Any: t`Edit and delete channel`,
      },
    },
    {
      key: "ManageServer",
      value: 2n ** 1n,
      title: t`Manage Server`,
      description: {
        Server: t`Edit the server's information and settings`,
      },
    },
    {
      key: "ManagePermissions",
      value: 2n ** 2n,
      title: t`Manage Permissions`,
      description: {
        Group: t`Whether other users can edit these settings`,
        TextChannel: t`Edit channel-specific role and default permissions`,
        Server: t`Edit any permissions on the server`,
      },
    },
    {
      key: "ManageRole",
      value: 2n ** 3n,
      title: t`Manage Roles`,
      description: {
        Server: t`Create and edit server roles`,
      },
    },
    {
      key: "ManageCustomisation",
      value: 2n ** 4n,
      title: t`Manage Customisation`,
      description: {
        Server: t`Create server emoji`,
      },
    },
    {
      heading: t`Members`,
      key: "KickMembers",
      value: 2n ** 6n,
      title: t`Kick Members`,
      description: {
        Server: t`Kick lower-ranking members from the server`,
      },
    },
    {
      key: "BanMembers",
      value: 2n ** 7n,
      title: t`Ban Members`,
      description: {
        Server: t`Ban lower-ranking members from the server`,
      },
    },
    {
      key: "TimeoutMembers",
      value: 2n ** 8n,
      title: t`Timeout Members`,
      description: {
        Server: t`Temporarily prevent lower-ranking members from interacting`,
      },
    },
    {
      key: "AssignRoles",
      value: 2n ** 9n,
      title: t`Assign Roles`,
      description: {
        Server: t`Assign lower-ranked roles to lower-ranking members`,
      },
    },
    {
      key: "ExcludeFromSlowmode",
      value: 2n ** 39n,
      title: t`Exclude from slowmode`,
      description: {
        Server: t`Bypass the channel slow mode restriction`,
      },
    },
    {
      key: "ChangeNickname",
      value: 2n ** 10n,
      title: t`Change Nickname`,
      description: {
        Server: t`Change own nickname`,
      },
    },
    {
      key: "ManageNicknames",
      value: 2n ** 11n,
      title: t`Manage Nicknames`,
      description: {
        Server: t`Change other members' nicknames`,
      },
    },
    {
      key: "ChangeAvatar",
      value: 2n ** 12n,
      title: t`Change Avatar`,
      description: {
        Server: t`Change own avatar`,
      },
    },
    {
      key: "RemoveAvatars",
      value: 2n ** 13n,
      title: t`Remove Avatars`,
      description: {
        Server: t`Remove other members' avatars`,
      },
    },
    {
      heading: t`Channels`,
      key: "ViewChannel",
      value: 2n ** 20n,
      title: t`View Channel`,
      description: {
        TextChannel: t`Able to access this channel`,
        Server: t`Able to access channels on this server`,
      },
    },
    {
      key: "ReadMessageHistory",
      value: 2n ** 21n,
      title: t`Read Message History`,
      description: {
        TextChannel: t`Read past messages sent in channel`,
        Server: t`Read past messages sent in channels`,
      },
    },
    {
      key: "SendMessage",
      value: 2n ** 22n,
      title: t`Send Messages`,
      description: {
        Group: t`Send messages in channel`,
        TextChannel: t`Send messages in channel`,
        Server: t`Send messages in channels`,
      },
    },
    {
      key: "ManageMessages",
      value: 2n ** 23n,
      title: t`Manage Messages`,
      description: {
        Group: t`Delete and pin messages sent by other members`,
        TextChannel: t`Delete and pin messages sent by other members`,
        Server: t`Delete and pin messages sent by other members`,
      },
    },
    {
      key: "ManageWebhooks",
      value: 2n ** 24n,
      title: t`Manage Webhooks`,
      description: {
        Group: t`Create and edit webhooks`,
        TextChannel: t`Create and edit webhooks`,
        Server: t`Create and edit webhooks`,
      },
    },
    {
      key: "InviteOthers",
      value: 2n ** 25n,
      title: t`Invite Others`,
      description: {
        Group: t`Add new members to the group`,
        Any: t`Create invites for others to use`,
      },
    },
    {
      heading: t`Messaging`,
      key: "SendEmbeds",
      value: 2n ** 26n,
      title: t`Send Embeds`,
      description: {
        Any: t`Send embedded content such as link embeds or custom embeds`,
      },
    },
    {
      key: "UploadFiles",
      value: 2n ** 27n,
      title: t`Upload Files`,
      description: {
        Any: t`Send attachments to chat`,
      },
    },
    {
      key: "Masquerade",
      value: 2n ** 28n,
      title: t`Masquerade`,
      description: {
        Any: t`Allow members to change name and avatar per-message`,
      },
    },
    {
      key: "React",
      value: 2n ** 29n,
      title: t`React`,
      description: {
        Any: t`React to messages with emoji`,
      },
    },
    {
      heading: t`Voice`,
      key: "Connect",
      value: 2n ** 30n,
      title: t`Connect`,
      description: {
        TextChannel: t`Connect to voice channel`,
        Server: t`Connect to voice channel`,
      },
    },
    {
      key: "Speak",
      value: 2n ** 31n,
      title: t`Speak`,
      description: {
        TextChannel: t`Able to speak in voice call`,
        Server: t`Able to speak in voice call`,
      },
    },
    {
      key: "Video",
      value: 2n ** 32n,
      title: t`Video`,
      description: {
        TextChannel: t`Share camera or screen in voice call`,
        Server: t`Share camera or screen in voice call`,
      },
    },
    {
      key: "MuteMembers",
      value: 2n ** 33n,
      title: t`Mute Members`,
      description: {
        TextChannel: t`Mute lower-ranking members in voice call`,
        Server: t`Mute lower-ranking members in voice call`,
      },
    },
    {
      key: "DeafenMembers",
      value: 2n ** 34n,
      title: t`Deafen Members`,
      description: {
        TextChannel: t`Deafen lower-ranking members in voice call`,
        Server: t`Deafen lower-ranking members in voice call`,
      },
    },
    {
      key: "MoveMembers",
      value: 2n ** 35n,
      title: t`Move Members`,
      description: {
        TextChannel: t`Move members between voice channels`,
        Server: t`Move members between voice channels`,
      },
    },
    {
      key: "Listen",
      value: 2n ** 36n,
      title: t`Listen`,
      description: {
        TextChannel: t`Hear other people and see their video`,
        Server: t`Hear other people and see their video`,
      },
    },
    {
      heading: t`Mentions`,
      key: "MentionEveryone",
      value: 2n ** 37n,
      title: t`Mention Everyone`,
      description: {
        Any: t`Mention everyone and online members inside the server`,
      },
    },
    {
      key: "MentionRoles",
      value: 2n ** 38n,
      title: t`Mention Roles`,
      description: {
        Any: t`Mention specific roles`,
      },
    },
  ];

  /**
   * Find description for this permission in context
   * If null, don't show this permission entry
   * @param entry Entry
   * @returns Description or null
   */
  function description(entry: (typeof Permissions)[number]) {
    const desc = entry.description;
    return desc[context] ?? desc.Any;
  }

  const [search, setSearch] = createSignal("");

  /** Permissions grouped under their headings, filtered by the search box */
  const groups = () => {
    const q = search().trim().toLowerCase();
    const out: { heading: string; entries: (typeof Permissions)[number][] }[] = [];
    for (const entry of Permissions) {
      if (entry.heading) out.push({ heading: entry.heading, entries: [] });
      const desc = description(entry);
      if (!desc) continue;
      if (q && !entry.title.toLowerCase().includes(q) && !desc.toLowerCase().includes(q)) continue;
      out[out.length - 1].entries.push(entry);
    }
    return out.filter((g) => g.entries.length);
  };

  const isOverride = () => props.type.startsWith("channel_");
  const can = (entry: (typeof Permissions)[number]) =>
    (props.context.permission & entry.value) === entry.value;

  function clearAll() {
    setValue([0n, 0n]);
  }

  return (
    <Page>
      <div class="tools">
        <SearchBox placeholder={t`Search permissions`} value={search()} onInput={(e) => setSearch(e.currentTarget.value)} />
        <Show when={isOverride()}>
          <RowButton type="button" onClick={clearAll} disabled={value()[0] === 0n && value()[1] === 0n}>
            <Trans>Clear overrides</Trans>
          </RowButton>
        </Show>
      </div>

      <Show when={isOverride()}>
        <div class="legend">
          <span>
            <i data-k="deny">
              <Symbol size={14}>close</Symbol>
            </i>
            <Trans>Deny</Trans>
          </span>
          <span>
            <i data-k="neutral">
              <Symbol size={14}>remove</Symbol>
            </i>
            <Trans>Inherit from role</Trans>
          </span>
          <span>
            <i data-k="allow">
              <Symbol size={14}>check</Symbol>
            </i>
            <Trans>Allow</Trans>
          </span>
        </div>
      </Show>

      <For each={groups()} fallback={<div class="none">{t`No permissions match your search.`}</div>}>
        {(group) => (
          <div class="group">
            <h3>{group.heading}</h3>
            <SettingsCard>
              <For each={group.entries}>
                {(entry) => (
                  <SettingsRow
                    title={entry.title}
                    description={description(entry) as string}
                    control={
                      isOverride() ? (
                        <TriState
                          disabled={!can(entry)}
                          value={
                            (value()[0] & entry.value) == entry.value
                              ? "allow"
                              : (value()[1] & entry.value) == entry.value
                                ? "deny"
                                : "neutral"
                          }
                          onChange={(target) => {
                            let allow = value()[0] & ~entry.value;
                            let deny = value()[1] & ~entry.value;
                            if (target === "allow") allow |= entry.value;
                            if (target === "deny") deny |= entry.value;
                            setValue([allow, deny]);
                          }}
                        />
                      ) : (
                        <Toggle
                          label={entry.title}
                          disabled={!can(entry)}
                          checked={(value()[0] & entry.value) == entry.value}
                          onChange={() => setValue((v) => [v[0] ^ BigInt(entry.value), v[1]])}
                        />
                      )
                    }
                  />
                )}
              </For>
            </SettingsCard>
          </div>
        )}
      </For>

      <Show when={unsavedChanges()}>
        <SaveBar>
          <span>
            <Show when={failed()} fallback={<Trans>Careful, you have unsaved changes!</Trans>}>
              <span class="err">
                <Trans>Couldn't save your changes. Try again.</Trans>
              </span>
            </Show>
          </span>
          <button type="button" class="reset" disabled={saving()} onClick={reset}>
            <Trans>Reset</Trans>
          </button>
          <button type="button" class="save" disabled={saving()} onClick={save}>
            <Show when={saving()}>
              <CircularProgress />
            </Show>
            <Trans>Save changes</Trans>
          </button>
        </SaveBar>
      </Show>
    </Page>
  );
}

/**
 * Deny / inherit / allow switch for channel overrides
 */
function TriState(props: {
  value: "allow" | "deny" | "neutral";
  onChange: (value: "allow" | "deny" | "neutral") => void;
  disabled?: boolean;
}) {
  const { t } = useLingui();
  const opts = () =>
    [
      ["deny", "close", t`Deny`],
      ["neutral", "remove", t`Inherit from role`],
      ["allow", "check", t`Allow`],
    ] as const;

  return (
    <TriBase role="radiogroup" data-disabled={props.disabled ? "" : undefined}>
      <For each={opts()}>
        {([key, icon, label]) => (
          <button
            type="button"
            role="radio"
            aria-label={label}
            aria-checked={props.value === key}
            disabled={props.disabled}
            data-k={key}
            data-on={props.value === key ? "" : undefined}
            onClick={() => props.onChange(key)}
          >
            <Symbol size={16}>{icon}</Symbol>
          </button>
        )}
      </For>
    </TriBase>
  );
}

const TriBase = styled("div", {
  base: {
    display: "flex",
    gap: "2px",
    padding: "3px",
    borderRadius: "10px",
    background: "var(--md-sys-color-surface-container-high)",
    "&[data-disabled]": { opacity: 0.5 },
    "& button": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "28px",
      border: "none",
      borderRadius: "7px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background 0.12s, color 0.12s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      _disabled: { cursor: "default" },
    },
    "& button[data-on][data-k=deny]": { color: "#fff", background: "var(--md-sys-color-error)" },
    "& button[data-on][data-k=neutral]": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
    "& button[data-on][data-k=allow]": { color: "#fff", background: "#10b981" },
  },
});

const Page = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    paddingBottom: "80px",
    "& .tools": { display: "flex", alignItems: "center", gap: "10px", "& > :first-child": { flex: 1 } },
    "& .legend": {
      display: "flex",
      flexWrap: "wrap",
      gap: "16px",
      fontSize: "12.5px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .legend span": { display: "inline-flex", alignItems: "center", gap: "6px" },
    "& .legend i": { display: "grid", placeItems: "center", width: "20px", height: "20px", borderRadius: "6px", fontStyle: "normal" },
    "& .legend i[data-k=deny]": { color: "#fff", background: "var(--md-sys-color-error)" },
    "& .legend i[data-k=neutral]": { background: "var(--md-sys-color-surface-container-highest)" },
    "& .legend i[data-k=allow]": { color: "#fff", background: "#10b981" },
    "& .group": { display: "flex", flexDirection: "column", gap: "8px" },
    "& .group h3": {
      margin: "4px 0 0",
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .none": { padding: "24px", textAlign: "center", fontSize: "13.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});
