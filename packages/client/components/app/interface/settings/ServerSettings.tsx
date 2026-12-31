import {
  BiSolidChat,
  BiSolidDoorOpen,
  BiSolidEnvelope,
  BiSolidFlagAlt,
  BiSolidGroup,
  BiSolidHappyBeaming,
  BiSolidBarChartAlt2,
  BiSolidInfoCircle,
  BiRegularLink,
  BiSolidPlug,
  BiSolidPurchaseTag,
  BiSolidRocket,
  BiSolidStar,
  BiSolidTrash,
  BiSolidUserX,
} from "solid-icons/bi";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Server } from "stoat.js";

import { useUser } from "@revolt/client";
import { TextWithEmoji } from "@revolt/markdown";
import { useModals } from "@revolt/modal";
import { ColouredText } from "@revolt/ui";

import { SettingsConfiguration } from ".";
import { ChannelPermissionsEditor } from "./channel/permissions/ChannelPermissionsEditor";
import { Moderation } from "./server/Moderation";
import { ServerPreferences, Audit } from "./server/Community";
import Overview from "./server/Overview";
import { ServerBoost } from "./server/Boost";
import { BoostPerks } from "./server/BoostPerks";
import { Engagement } from "./server/Engagement";
import { ServerStatistics, ServerWebhooks, VanityUrl } from "./server/Insights";
import { ServerTagSettings } from "./server/ServerTagSettings";
import { ThreadSettings } from "./server/ThreadSettings";
import { ListServerBans } from "./server/bans/ListBans";
import { EmojiList } from "./server/emojis/EmojiList";
import { ListServerInvites } from "./server/invites/ListServerInvites";
import { ServerRoleEditor } from "./server/roles/ServerRoleEditor";
import { ServerRoleOverview } from "./server/roles/ServerRoleOverview";

const Config: SettingsConfiguration<Server> = {
  /**
   * Page titles
   * @param key
   */
  title(ctx, key) {
    const { t } = useLingui();

    if (key.startsWith("roles/")) {
      if (key === "roles/default") return t`Default Permissions`;

      return ctx.context.roles.get(key.substring(6))?.name ?? "";
    }

    return ctx.entries
      .flatMap((category) => category.entries)
      .find((entry) => entry.id === key)?.title as string;
  },

  /**
   * Render the current server settings page
   */
  // we take care of the reactivity ourselves
  /* eslint-disable solid/components-return-once */
  render(props, server) {
    const id = props.page();

    if (!server.$exists) {
      useModals().pop();
      return null;
    }

    if (id?.startsWith("roles/")) {
      if (id === "roles/default") {
        return (
          <ChannelPermissionsEditor type="server_default" context={server} />
        );
      }

      return <ServerRoleEditor context={server} roleId={id.substring(6)} />;
    }

    // pages only managers may open, even if reached directly
    if (
      ["overview", "tag", "perks", "engagement", "threads", "invites", "stats", "vanity"].includes(id ?? "") &&
      !server.havePermission("ManageServer")
    ) {
      return null;
    }

    switch (id) {
      case "preferences": return <ServerPreferences server={server} />;
      case "audit": return <Audit server={server} />;
      case "members": return <Moderation server={server} />;
      case "overview":
        return <Overview server={server} />;
      case "emojis":
        return <EmojiList server={server} />;
      case "boost":
        return <ServerBoost server={server} />;
      case "tag":
        return <ServerTagSettings server={server} />;
      case "perks":
        return <BoostPerks server={server} />;
      case "engagement":
        return <Engagement server={server} />;
      case "threads":
        return <ThreadSettings server={server} />;
      case "stats":
        return <ServerStatistics server={server} />;
      case "vanity":
        return <VanityUrl server={server} />;
      case "webhooks":
        return <ServerWebhooks server={server} />;
      case "roles":
        return <ServerRoleOverview context={server} />;
      case "invites":
        return <ListServerInvites server={server} />;
      case "bans":
        return <ListServerBans server={server} />;

      default:
        return null;
    }
  },
  /* eslint-enable solid/components-return-once */

  /**
   * Generate list of categories / entries for server settings
   * @returns List
   */
  list(server) {
    const user = useUser();
    const { openModal } = useModals();

    return {
      context: server,
      entries: [
        {
          title: <TextWithEmoji content={server.name} />,
          entries: [
            {
              hidden: !server.havePermission("ManageServer"),
              id: "overview",
              icon: <BiSolidInfoCircle size={20} />,
              title: <Trans>Overview</Trans>,
            },

            { id: "preferences", icon: <BiSolidEnvelope size={20}/>, title: <Trans>Privacy and notifications</Trans> },
            { id: "audit", hidden: !server.havePermission("ManageServer"), icon: <BiSolidBarChartAlt2 size={20}/>, title: <Trans>Audit log</Trans> },
            {
              id: "boost",
              icon: <BiSolidRocket size={20} />,
              title: <Trans>Server Boost</Trans>,
            },
            {
              hidden: !server.havePermission("ManageServer"),
              id: "tag",
              icon: <BiSolidPurchaseTag size={20} />,
              title: <Trans>Server Tag</Trans>,
            },
            {
              hidden: !server.havePermission("ManageServer"),
              id: "perks",
              icon: <BiSolidStar size={20} />,
              title: <Trans>Boost Perks</Trans>,
            },
            {
              hidden: !server.havePermission("ManageServer"),
              id: "engagement",
              icon: <BiSolidDoorOpen size={20} />,
              title: <Trans>Engagement</Trans>,
            },
            {
              hidden: !server.havePermission("ManageServer"),
              id: "threads",
              icon: <BiSolidChat size={20} />,
              title: <Trans>Threads</Trans>,
            },
            {
              hidden: !server.havePermission("ManageServer"),
              id: "stats",
              icon: <BiSolidBarChartAlt2 size={20} />,
              title: <Trans>Statistics</Trans>,
            },
            {
              hidden: !server.havePermission("ManageServer"),
              id: "vanity",
              icon: <BiRegularLink size={20} />,
              title: <Trans>Vanity URL</Trans>,
            },
          ],
        },
        {
          hidden: !server.havePermission("ManageCustomisation"),
          title: <Trans>Customisation</Trans>,
          entries: [
            {
              id: "emojis",
              icon: <BiSolidHappyBeaming size={20} />,
              title: <Trans>Emojis</Trans>,
            },
          ],
        },
        {
          hidden: !server.havePermission("ManageWebhooks"),
          title: <Trans>Apps</Trans>,
          entries: [
            {
              id: "webhooks",
              icon: <BiSolidPlug size={20} />,
              title: <Trans>Webhooks</Trans>,
            },
          ],
        },
        {
          hidden:
            !server.orPermission("ManageServer","KickMembers","BanMembers","TimeoutMembers"),
          title: <Trans>User Management</Trans>,
          entries: [
            {
              hidden: !server.orPermission("ManageServer","KickMembers","BanMembers","TimeoutMembers"),
              id: "members",
              icon: <BiSolidGroup size={20} />,
              title: <Trans>Moderation</Trans>,
            },
            {
              hidden: !(
                server.havePermission("ManageRole") ||
                server.havePermission("ManagePermissions")
              ),
              id: "roles",
              icon: <BiSolidFlagAlt size={20} />,
              title: <Trans>Roles</Trans>,
            },
            {
              hidden: !server.havePermission("ManageServer"),
              id: "invites",
              icon: <BiSolidEnvelope size={20} />,
              title: <Trans>Invites</Trans>,
            },
            {
              hidden: !server.havePermission("BanMembers"),
              id: "bans",
              icon: <BiSolidUserX size={20} />,
              title: <Trans>Bans</Trans>,
            },
          ],
        },
        {
          hidden: !(server.ownerId === user()?.id),
          entries: [
            {
              icon: (
                <BiSolidTrash size={20} color="var(--md-sys-color-error)" />
              ),
              title: (
                <ColouredText colour="var(--md-sys-color-error)">
                  <Trans>Delete Server</Trans>
                </ColouredText>
              ),
              /**
               * Handle server deletion request
               */
              onClick() {
                openModal({
                  type: "delete_server",
                  server,
                });
              },
            },
          ],
        },
      ],
    };
  },
};

export default Config;

export type ServerSettingsProps = {
  /**
   * Server
   */
  server: Server;
};
