/**
 * Scopes a bot can ask for when it is invited.
 *
 * The keys must match BOT_PERMISSIONS and BOT_DATA_ACCESS in
 * stoat-server/crates/core/models/src/v0/bots.rs
 */
export type BotScopeInfo = {
  /** Scope key stored on the bot */
  key: string;
  /** Short name shown to people. Also the message id in the catalog. */
  title: string;
  /** What the scope lets the bot do. Also the message id in the catalog. */
  description: string;
};

/** Permissions a bot can ask a server admin to grant with a role */
export const BOT_PERMISSION_SCOPES: BotScopeInfo[] = [
  {
    key: "ManageServer",
    title: "Manage server",
    description: "Edit the server's name, icon and other settings",
  },
  {
    key: "ManagePermissions",
    title: "Manage permissions",
    description: "Edit any permissions on the server",
  },
  {
    key: "ManageRole",
    title: "Manage roles",
    description: "Create, edit and delete server roles",
  },
  {
    key: "ManageCustomisation",
    title: "Manage customisation",
    description: "Create and edit server emoji",
  },
  {
    key: "KickMembers",
    title: "Kick members",
    description: "Remove lower-ranking members from the server",
  },
  {
    key: "BanMembers",
    title: "Ban members",
    description: "Ban lower-ranking members from the server",
  },
  {
    key: "TimeoutMembers",
    title: "Timeout members",
    description: "Stop lower-ranking members from speaking for a time",
  },
  {
    key: "AssignRoles",
    title: "Assign roles",
    description: "Give lower-ranked roles to other members",
  },
  {
    key: "ManageNicknames",
    title: "Manage nicknames",
    description: "Change other members' nicknames",
  },
  {
    key: "ViewChannel",
    title: "View channels",
    description: "See channels on the server",
  },
  {
    key: "ReadMessageHistory",
    title: "Read message history",
    description: "Read past messages sent in channels",
  },
  {
    key: "SendMessage",
    title: "Send messages",
    description: "Send messages in channels",
  },
  {
    key: "ManageMessages",
    title: "Manage messages",
    description: "Delete and pin messages sent by other members",
  },
  {
    key: "ManageWebhooks",
    title: "Manage webhooks",
    description: "Create and edit webhooks",
  },
  {
    key: "InviteOthers",
    title: "Invite others",
    description: "Create invites for other people to use",
  },
  {
    key: "SendEmbeds",
    title: "Send embeds",
    description: "Send embedded content such as link previews",
  },
  {
    key: "UploadFiles",
    title: "Upload files",
    description: "Send attachments and media in chat",
  },
  {
    key: "React",
    title: "Add reactions",
    description: "React to messages with emoji",
  },
  {
    key: "MentionEveryone",
    title: "Mention everyone",
    description: "Mention everyone and online members in the server",
  },
  {
    key: "Connect",
    title: "Connect",
    description: "Join voice channels",
  },
  {
    key: "Speak",
    title: "Speak",
    description: "Speak in voice calls",
  },
  {
    key: "Video",
    title: "Share video",
    description: "Share camera or screen in voice calls",
  },
  {
    key: "MuteMembers",
    title: "Mute members",
    description: "Mute lower-ranking members in voice calls",
  },
  {
    key: "DeafenMembers",
    title: "Deafen members",
    description: "Deafen lower-ranking members in voice calls",
  },
  {
    key: "MoveMembers",
    title: "Move members",
    description: "Move members between voice channels",
  },
];

/** Data a bot can ask to read after it joins */
export const BOT_DATA_ACCESS_SCOPES: (BotScopeInfo & { icon: string })[] = [
  {
    key: "MessageText",
    title: "Message text",
    description: "Can read what is written in the channels it can see.",
    icon: "chat",
  },
  {
    key: "MemberList",
    title: "Member list",
    description: "Can see everyone in the community, not only who is online.",
    icon: "group",
  },
  {
    key: "OnlineStatus",
    title: "Online status and activity",
    description: "Can see who is online and what they are playing or listening to.",
    icon: "visibility",
  },
];

/** Find the info for a permission key */
export function findBotPermission(key: string): BotScopeInfo | undefined {
  return BOT_PERMISSION_SCOPES.find((scope) => scope.key === key);
}

/** Find the info for a data access key */
export function findBotDataAccess(
  key: string,
): (BotScopeInfo & { icon: string }) | undefined {
  return BOT_DATA_ACCESS_SCOPES.find((scope) => scope.key === key);
}
