import { useLingui } from "@lingui-solid/solid/macro";

/**
 * Scopes a bot can ask for when it is invited.
 *
 * The keys must match BOT_PERMISSIONS and BOT_DATA_ACCESS in
 * stoat-server/crates/core/models/src/v0/bots.rs
 */
export type BotScopeInfo = {
  /** Scope key stored on the bot */
  key: string;
  /** Short name shown to people. */
  title: string;
  /** What the scope lets the bot do. */
  description: string;
};

export function useBotScopes() {
  const { t } = useLingui();

  /** Permissions a bot can ask a server admin to grant with a role */
  const BOT_PERMISSION_SCOPES: BotScopeInfo[] = [
    {
      key: "ManageServer",
      get title() { return t`Manage server`; },
      get description() { return t`Edit the server's name, icon and other settings`; },
    },
    {
      key: "ManagePermissions",
      get title() { return t`Manage permissions`; },
      get description() { return t`Edit any permissions on the server`; },
    },
    {
      key: "ManageRole",
      get title() { return t`Manage roles`; },
      get description() { return t`Create, edit and delete server roles`; },
    },
    {
      key: "ManageCustomisation",
      get title() { return t`Manage customisation`; },
      get description() { return t`Create and edit server emoji`; },
    },
    {
      key: "KickMembers",
      get title() { return t`Kick members`; },
      get description() { return t`Remove lower-ranking members from the server`; },
    },
    {
      key: "BanMembers",
      get title() { return t`Ban members`; },
      get description() { return t`Ban lower-ranking members from the server`; },
    },
    {
      key: "TimeoutMembers",
      get title() { return t`Timeout members`; },
      get description() { return t`Stop lower-ranking members from speaking for a time`; },
    },
    {
      key: "AssignRoles",
      get title() { return t`Assign roles`; },
      get description() { return t`Give lower-ranked roles to other members`; },
    },
    {
      key: "ManageNicknames",
      get title() { return t`Manage nicknames`; },
      get description() { return t`Change other members' nicknames`; },
    },
    {
      key: "ViewChannel",
      get title() { return t`View channels`; },
      get description() { return t`See channels on the server`; },
    },
    {
      key: "ReadMessageHistory",
      get title() { return t`Read message history`; },
      get description() { return t`Read past messages sent in channels`; },
    },
    {
      key: "SendMessage",
      get title() { return t`Send messages`; },
      get description() { return t`Send messages in channels`; },
    },
    {
      key: "ManageMessages",
      get title() { return t`Manage messages`; },
      get description() { return t`Delete and pin messages sent by other members`; },
    },
    {
      key: "ManageWebhooks",
      get title() { return t`Manage webhooks`; },
      get description() { return t`Create and edit webhooks`; },
    },
    {
      key: "InviteOthers",
      get title() { return t`Invite others`; },
      get description() { return t`Create invites for other people to use`; },
    },
    {
      key: "SendEmbeds",
      get title() { return t`Send embeds`; },
      get description() { return t`Send embedded content such as link previews`; },
    },
    {
      key: "UploadFiles",
      get title() { return t`Upload files`; },
      get description() { return t`Send attachments and media in chat`; },
    },
    {
      key: "React",
      get title() { return t`Add reactions`; },
      get description() { return t`React to messages with emoji`; },
    },
    {
      key: "MentionEveryone",
      get title() { return t`Mention everyone`; },
      get description() { return t`Mention everyone and online members in the server`; },
    },
    {
      key: "Connect",
      get title() { return t`Connect`; },
      get description() { return t`Join voice channels`; },
    },
    {
      key: "Speak",
      get title() { return t`Speak`; },
      get description() { return t`Speak in voice calls`; },
    },
    {
      key: "Video",
      get title() { return t`Share video`; },
      get description() { return t`Share camera or screen in voice calls`; },
    },
    {
      key: "MuteMembers",
      get title() { return t`Mute members`; },
      get description() { return t`Mute lower-ranking members in voice calls`; },
    },
    {
      key: "DeafenMembers",
      get title() { return t`Deafen members`; },
      get description() { return t`Deafen lower-ranking members in voice calls`; },
    },
    {
      key: "MoveMembers",
      get title() { return t`Move members`; },
      get description() { return t`Move members between voice channels`; },
    },
  ];

  /** Data a bot can ask to read after it joins */
  const BOT_DATA_ACCESS_SCOPES: (BotScopeInfo & { icon: string })[] = [
    {
      key: "MessageText",
      get title() { return t`Message text`; },
      get description() { return t`Can read what is written in the channels it can see.`; },
      icon: "chat",
    },
    {
      key: "MemberList",
      get title() { return t`Member list`; },
      get description() { return t`Can see everyone in the community, not only who is online.`; },
      icon: "group",
    },
    {
      key: "OnlineStatus",
      get title() { return t`Online status and activity`; },
      get description() { return t`Can see who is online and what they are playing or listening to.`; },
      icon: "visibility",
    },
  ];

  /** Find the info for a permission key */
  function findBotPermission(key: string): BotScopeInfo | undefined {
    return BOT_PERMISSION_SCOPES.find((scope) => scope.key === key);
  }

  /** Find the info for a data access key */
  function findBotDataAccess(
    key: string,
  ): (BotScopeInfo & { icon: string }) | undefined {
    return BOT_DATA_ACCESS_SCOPES.find((scope) => scope.key === key);
  }

  return { BOT_PERMISSION_SCOPES, BOT_DATA_ACCESS_SCOPES, findBotPermission, findBotDataAccess };
}
