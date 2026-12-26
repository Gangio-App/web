import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Server } from "stoat.js";
import { css } from "styled-system/css";

import { useClient, useClientLifecycle } from "@revolt/client";
import { useUser } from "@revolt/markdown/users";
import { useModals } from "@revolt/modal";
import { ColouredText, Column, Text, iconSize } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import MdAccountCircle from "@material-design-icons/svg/outlined/account_circle.svg?component-solid";
import MdCoffee from "@material-design-icons/svg/outlined/coffee.svg?component-solid";
import MdLanguage from "@material-design-icons/svg/outlined/language.svg?component-solid";
import MdLink from "@material-design-icons/svg/outlined/link.svg?component-solid";
import MdLogout from "@material-design-icons/svg/outlined/logout.svg?component-solid";
import MdMemory from "@material-design-icons/svg/outlined/memory.svg?component-solid";
import MdNewReleases from "@material-design-icons/svg/outlined/new_releases.svg?component-solid";
import MdMic from "@material-design-icons/svg/outlined/mic.svg?component-solid";
import MdNotifications from "@material-design-icons/svg/outlined/notifications.svg?component-solid";
import MdPalette from "@material-design-icons/svg/outlined/palette.svg?component-solid";
import MdPrivacyTip from "@material-design-icons/svg/outlined/privacy_tip.svg?component-solid";
import MdRateReview from "@material-design-icons/svg/outlined/rate_review.svg?component-solid";
import MdGroupAdd from "@material-design-icons/svg/outlined/group_add.svg?component-solid";
import MdScience from "@material-design-icons/svg/outlined/science.svg?component-solid";
import MdSmartToy from "@material-design-icons/svg/outlined/smart_toy.svg?component-solid";
import MdVerifiedUser from "@material-design-icons/svg/outlined/verified_user.svg?component-solid";
import MdWorkspacePremium from "@material-design-icons/svg/outlined/workspace_premium.svg?component-solid";

import pkg from "../../../../../../package.json";

import { genesisTierIcon } from "@revolt/app/interface/GenesisIcon";

import { SettingsConfiguration } from ".";
import { MyAccount } from "./user/Account";
import { ContentSocial } from "./user/ContentSocial";
import { FamilyCenter } from "./user/FamilyCenter";
import AdvancedSettings from "./user/Advanced";
import DataPrivacy from "./user/DataPrivacy";
import { Feedback } from "./user/Feedback";
import { Referrals } from "./user/Referrals";
import { LanguageSettings } from "./user/Language";
import Native from "./user/Native";
import KeybindSettings from "./user/Keybinds";
import Notifications from "./user/Notifications";
import { Sessions } from "./user/Sessions";
import { AccountCard } from "./user/_AccountCard";
import { AppearanceMenu, AppearanceMenuClassic } from "./user/appearance";
import { useClassicSettings } from "./_layout/Sidebar";
import { MyBots, ViewBot } from "./user/bots";
import { GenesisSettings } from "./user/genesis";
import { Integrations } from "./user/Integrations";
import { EditProfile } from "./user/profile";
import { Decorations } from "./user/profile/Decorations";
import { EditSubscription } from "./user/subscriptions";
import { VoiceSettings } from "./user/voice/VoiceSettings";

const Config: SettingsConfiguration<{ server: Server }> = {
  /**
   * Page titles
   * @param key
   */
  title(ctx, key) {
    if (key.startsWith("bots/")) {
      const user = useUser(key.substring(5));
      return user()!.username;
    }

    return ctx.entries
      .flatMap((category) => category.entries)
      .find((entry) => entry.id === key)?.title as string;
  },

  /**
   * Render the current client settings page
   */
  // we take care of the reactivity ourselves
  /* eslint-disable solid/reactivity */
  /* eslint-disable solid/components-return-once */
  render(props) {
    const id = props.page();
    const client = useClient();

    if (id?.startsWith("bots/")) {
      const bot = client().bots.get(id.substring("bots/".length))!;
      return <ViewBot bot={bot!} />;
    }

    switch (id) {
      case "account":
        return <MyAccount />;
      case "appearance":
        return useClassicSettings() ? <AppearanceMenuClassic /> : <AppearanceMenu />;
      case "advanced":
        return <AdvancedSettings />;
      case "profile":
        return <EditProfile />;
      case "decorations":
        return <Decorations />;
      case "integrations":
        return <Integrations />;
      case "sessions":
        return <Sessions />;
      case "privacy":
        return <DataPrivacy />;
      case "social":
        return <ContentSocial />;
      case "family":
        return <FamilyCenter />;
      case "bots":
        return <MyBots />;
      case "language":
        return <LanguageSettings />;
      case "feedback":
        return <Feedback />;
      case "genesis":
        return <GenesisSettings />;
      case "referrals":
        return <Referrals />;
      case "subscribe":
        return <EditSubscription />;
      case "native":
        return <Native />;
      case "keybinds":
        return <KeybindSettings />;
      case "voice":
        return <VoiceSettings />;
      case "notifications":
        return <Notifications />;
      default:
        return null;
    }
  },
  /* eslint-enable solid/reactivity */
  /* eslint-enable solid/components-return-once */

  /**
   * Generate list of categories / entries for client settings
   * @returns List
   */
  list() {
    const { pop, openModal } = useModals();
    const { logout } = useClientLifecycle();
    const { t } = useLingui();
    const isNew = <Trans>New</Trans>;

    return {
      context: null!,
      prepend: (
        <Column gap="s">
          <AccountCard />
          <div />
        </Column>
      ),
      append: (
        <Column gap="none">
          <Text class="label">
            <span class={css({ userSelect: "none", fontWeight: "bold" })}>
              <Trans>Version:</Trans>
            </span>{" "}
            <span class={css({ userSelect: "all" })}>{pkg.version}</span>
          </Text>
          <Show when={window.native}>
            <Text class="label">
              Gangio for Desktop {window.native.versions.desktop()}
            </Text>
            <Text class="label">
              <span
                class={css({
                  fontSize: "0.8em",
                  lineHeight: "0.8em",
                  opacity: "0.5",
                })}
              >
                {window.native.versions.electron()},{" "}
                {window.native.versions.node()},{" "}
                {window.native.versions.chrome()}
              </span>
            </Text>
          </Show>
        </Column>
      ),
      entries: [
        {
          title: <Trans>Account</Trans>,
          entries: [
            {
              id: "account",
              icon: <Symbol size={20}>person</Symbol>,
              title: <Trans>My Account</Trans>,
              keywords: t`email password username two-factor 2fa mfa delete disable`,
              sections: [
                { id: "info", title: <Trans>Account info</Trans> },
                { id: "health", title: <Trans>Account health</Trans> },
                { id: "security", title: <Trans>Password & security</Trans> },
                { id: "status", title: <Trans>Account status</Trans> },
              ],
            },
            {
              id: "profile",
              icon: <MdAccountCircle {...iconSize(20)} />,
              title: <Trans>Profile</Trans>,
              keywords: t`avatar banner bio`,
              sections: [
                { id: "servers", title: <Trans>Server profiles</Trans> },
              ],
            },
            {
              id: "decorations",
              icon: <Symbol size={20}>auto_awesome</Symbol>,
              title: <Trans>Profile customization</Trans>,
              keywords: t`frame name style font effect colour server tag clan badge typing vibe`,
            },

            {
              id: "privacy",
              icon: <MdPrivacyTip {...iconSize(20)} />,
              title: <Trans>Data & Privacy</Trans>,
              badge: isNew,
              keywords: t`activity streamer mode bio visibility data request`,
              sections: [
                { id: "how", title: <Trans>How Gangio uses your data</Trans> },
                { id: "profile", title: <Trans>Profile privacy</Trans> },
                { id: "streamer", title: <Trans>Streamer mode</Trans> },
                { id: "data", title: <Trans>Your data</Trans> },
              ],
            },
            {
              id: "social",
              icon: <Symbol size={20}>forum</Symbol>,
              title: <Trans>Messaging Permissions</Trans>,
              badge: isNew,
              keywords: t`messages dm direct message requests blocked friends spam filter friend requests`,
              sections: [
                { id: "dms", title: <Trans>Direct messages</Trans> },
                { id: "spam", title: <Trans>Spam filters</Trans> },
                { id: "friends", title: <Trans>Friend requests</Trans> },
                { id: "people", title: <Trans>Ignore & block</Trans> },
              ],
            },
            {
              id: "family",
              icon: <Symbol size={20}>family_restroom</Symbol>,
              title: <Trans>Family Center</Trans>,
              badge: isNew,
              keywords: t`parent guardian teen safety`,
              sections: [
                { id: "connect", title: <Trans>Connect</Trans> },
                { id: "activity", title: <Trans>Weekly summary</Trans> },
                { id: "privacy", title: <Trans>What's shared</Trans> },
              ],
            },
            {
              id: "sessions",
              icon: <MdVerifiedUser {...iconSize(20)} />,
              title: <Trans>Devices</Trans>,
              keywords: t`sessions logged in log out`,
            },
            {
              id: "integrations",
              icon: <MdLink {...iconSize(20)} />,
              title: <Trans>Connections</Trans>,
              keywords: t`spotify steam integrations`,
            },
          ],
        },
        {
          title: "Gangio",
          entries: [
            {
              id: "genesis",
              icon: <img src={genesisTierIcon(1)} width={20} height={20} alt="" />,
              title: "Genesis",
              keywords: t`subscription plan billing payment invoice card cancel renew membership`,
            },
            {
              id: "bots",
              icon: <MdSmartToy {...iconSize(20)} />,
              title: <Trans>My Bots</Trans>,
            },
            {
              id: "referrals",
              icon: <MdGroupAdd {...iconSize(20)} />,
              title: <Trans>Referrals</Trans>,
            },
            {
              id: "feedback",
              icon: <MdRateReview {...iconSize(20)} />,
              title: <Trans>Feedback</Trans>,
            },
          ],
        },
        {
          title: <Trans>Subscriptions</Trans>,
          hidden: import.meta.env.PROD,
          entries: [
            {
              id: "subscribe",
              icon: <MdWorkspacePremium {...iconSize(20)} />,
              title: "[premium]",
            },
          ],
        },
        {
          title: <Trans>App Settings</Trans>,
          entries: [
            // {
            //   id: "audio",
            //   icon: <MdSpeaker {...iconSize(20)} />,
            //   title: t("app.settings.pages.audio.title"),
            //   hidden:
            //     !getController("state").experiments.isEnabled("voice_chat"),
            // },
            {
              id: "voice",
              icon: <MdMic {...iconSize(20)} />,
              title: <Trans>Voice</Trans>,
              keywords: "microphone mic speaker headphones volume noise echo test",
              sections: [
                { id: "io", title: <Trans>Input & output</Trans> },
                { id: "volume", title: <Trans>Volume</Trans> },
                { id: "processing", title: <Trans>Voice processing</Trans> },
              ],
            },
            {
              id: "appearance",
              icon: <MdPalette {...iconSize(20)} />,
              title: <Trans>Appearance</Trans>,
              keywords: "theme dark light accent colour color font size emoji",
              sections: [
                { id: "theme", title: <Trans>Theme</Trans> },
                { id: "text", title: <Trans>Text & spacing</Trans> },
                { id: "chat", title: <Trans>Chat</Trans> },
              ],
            },
            // {
            //   id: "accessibility",
            //   icon: <MdAccessibility {...iconSize(20)} />,
            //   title: t("app.settings.pages.accessibility.title"),
            // },
            // {
            //   id: "plugins",
            //   icon: <MdExtension {...iconSize(20)} />,
            //   title: t("app.settings.pages.plugins.title"),
            //   hidden: !getController("state").experiments.isEnabled("plugins"),
            // },
            {
              id: "notifications",
              icon: <MdNotifications {...iconSize(20)} />,
              title: <Trans>Notifications</Trans>,
              keywords: t`sounds desktop alerts friend requests calls reactions online`,
              sections: [
                { id: "overview", title: <Trans>Overview</Trans> },
                { id: "notify", title: <Trans>Notify me when…</Trans> },
                { id: "sounds", title: <Trans>Sounds</Trans> },
              ],
            },
            {
              id: "keybinds",
              icon: <Symbol size={20}>keyboard</Symbol>,
              title: <Trans>Keybinds</Trans>,
              sections: [
                { id: "keybinds_app", title: <Trans>App</Trans> },
                { id: "keybinds_voice", title: <Trans>Voice</Trans> },
                { id: "keybinds_room", title: <Trans>3D room</Trans> },
              ],
            },
            {
              id: "language",
              icon: <MdLanguage {...iconSize(20)} />,
              title: <Trans>Language</Trans>,
            },
            // {
            //   id: "sync",
            //   icon: <MdSync {...iconSize(20)} />,
            //   title: t("app.settings.pages.sync.title"),
            // },
            {
              id: "native",
              hidden: !window.native,
              icon: <Symbol size={20}>desktop_windows</Symbol>,
              title: <Trans>Desktop</Trans>,
            },
            // {
            //   id: "experiments",
            //   icon: <MdScience {...iconSize(20)} />,
            //   title: <Trans>Experiments</Trans>,
            // },
          ],
        },
        {
          entries: [
            {
              onClick: () => openModal({ type: "changelog" }),
              icon: <MdNewReleases {...iconSize(20)} />,
              title: <Trans>Changelog</Trans>,
            },
            {
              href: "https://github.com/Gangio-App",
              icon: <MdMemory {...iconSize(20)} />,
              title: <Trans>Source Code</Trans>,
            },
            {
              id: "advanced",
              icon: <MdScience {...iconSize(20)} />,
              title: <Trans>Advanced</Trans>,
            },
            {
              href: "https://buymeacoffee.com/korybantes",
              icon: <MdCoffee {...iconSize(20)} />,
              title: <Trans>Donate</Trans>,
            },
            {
              id: "logout",
              icon: (
                <MdLogout {...iconSize(20)} fill="var(--md-sys-color-error)" />
              ),
              title: (
                <ColouredText colour="var(--md-sys-color-error)">
                  <Trans>Log Out</Trans>
                </ColouredText>
              ),
              onClick() {
                pop();
                logout();
              },
            },
          ],
        },
      ],
    };
  },
};

export default Config;
