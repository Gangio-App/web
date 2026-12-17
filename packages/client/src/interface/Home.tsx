import { Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { PublicChannelInvite } from "stoat.js";
import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { IS_DEV, useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import {
  Button,
  CategoryButton,
  Column,
  Header,
  iconSize,
  main,
} from "@revolt/ui";

import MdAddCircle from "@material-design-icons/svg/filled/add_circle.svg?component-solid";
import MdDownload from "@material-design-icons/svg/filled/download.svg?component-solid";
import MdExplore from "@material-design-icons/svg/filled/explore.svg?component-solid";
import MdGroups3 from "@material-design-icons/svg/filled/groups_3.svg?component-solid";
import MdHome from "@material-design-icons/svg/filled/home.svg?component-solid";
import MdPayments from "@material-design-icons/svg/filled/payments.svg?component-solid";
import MdPersonAdd from "@material-design-icons/svg/filled/person_add.svg?component-solid";
import MdRateReview from "@material-design-icons/svg/filled/rate_review.svg?component-solid";
import MdSettings from "@material-design-icons/svg/filled/settings.svg?component-solid";

import Wordmark from "../../public/assets/web/wordmark.svg?component-solid";

import { GangCoin } from "@revolt/app/interface/GangCoin";

import { ActiveNow } from "./ActivityFeed";
import { HeaderIcon } from "./common/CommonHeader";

/**
 * Base layout of the home page (main column + full-height Active Now sidebar)
 */
const Base = styled("div", {
  base: {
    width: "100%",
    minHeight: 0,
    display: "flex",
    flexDirection: "row",

    color: "var(--md-sys-color-on-surface)",
  },
});

const MainCol = styled("div", {
  base: {
    flexGrow: 1,
    minWidth: 0,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
  },
});

/**
 * Centre column next to the friend activity sidebar
 */
const Body = styled("div", {
  base: { flexGrow: 1, minHeight: 0, display: "flex" },
});

const Side = styled("aside", {
  base: {
    width: "320px",
    flexShrink: 0,
    padding: "16px",
    overflowY: "auto",
    scrollbarWidth: "none",
    borderLeft: "1px solid var(--md-sys-color-outline-variant)",
    "@media (max-width: 1100px)": { display: "none" },
  },
});

/**
 * Layout of the content as a whole
 */
const content = cva({
  base: {
    ...main.raw(),

    padding: "48px 0",
    flexGrow: 1,
    minWidth: 0,

    gap: "32px",
    alignItems: "center",
    justifyContent: "center",
  },
});

/**
 * Layout of the buttons
 */
const Buttons = styled("div", {
  base: {
    gap: "8px",
    padding: "8px",
    display: "flex",
    borderRadius: "var(--borderRadius-lg)",

    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-variant)",
    "@media (max-width: 768px)": {
      flexDirection: "column",
      padding: "16px",
      width: "100%",
    },
  },
});

/**
 * Make sure the columns are separated
 */
const SeparatedColumn = styled(Column, {
  base: {
    justifyContent: "stretch",
    marginInline: "0.25em",
    width: "260px",
    "& > *": {
      flexGrow: 1,
    },
    "@media (max-width: 768px)": {
      width: "100%",
      marginInline: 0,
    },
  },
});

/**
 * Home page
 */
export function HomePage() {
  const { openModal } = useModals();
  const navigate = useNavigate();
  const client = useClient();

  // Gangio Official Server: go to it if the user is a member, otherwise
  // offer to join through its permanent invite.
  const OFFICIAL_SERVER_ID = "01M9AM86F4VSJHW1QYPPWW9HB9";
  // the invite is set in the admin panel (Onboarding)
  const officialInvite = () =>
    fetch("/api/news/public/onboarding")
      .then((r) => r.json())
      .then((d: { invite?: string | null }) => d.invite || "gangio")
      .catch(() => "gangio");
  const showLoungeButton = true;
  const isInLounge = () =>
    client()!.servers.get(OFFICIAL_SERVER_ID) !== undefined;

  return (
    <Base>
      <MainCol>
        <Header placement="primary">
          <HeaderIcon>
            <MdHome {...iconSize(22)} />
          </HeaderIcon>
          <Trans>Home</Trans>
        </Header>
        <Body>
          <div use:scrollable={{ class: content() }}>
        <Column>
          <Wordmark
            class={css({
              width: "160px",
              fill: "var(--md-sys-color-on-surface)",
            })}
          />
        </Column>
        <Buttons>
          <SeparatedColumn>
            <CategoryButton
              onClick={() =>
                openModal({
                  type: "create_group_or_server",
                  client: client()!,
                })
              }
              description={
                <Trans>
                  Invite all of your friends, some cool bots, and throw a big
                  party.
                </Trans>
              }
              icon={<MdAddCircle />}
            >
              <Trans>Create a group or server</Trans>
            </CategoryButton>
            <CategoryButton
              variant="filled"
              onClick={() =>
                openModal({
                  type: "settings",
                  config: "user",
                  context: { page: "referrals" },
                })
              }
              description={
                <Trans>
                  Share your invite link and unlock exclusive Genesis profile
                  badges.
                </Trans>
              }
              icon={<MdPersonAdd />}
            >
              <Trans>Invite friends, earn badges</Trans>
            </CategoryButton>
            <CategoryButton
              onClick={() => navigate("/gang-coins")}
              description={
                <Trans>
                  Earn coins by hanging out and spend them on frames, name
                  styles, gifts and boosts.
                </Trans>
              }
              icon={<GangCoin size={24} />}
            >
              <Trans>What are Gang Coins?</Trans>
            </CategoryButton>
            <CategoryButton
              variant="tertiary"
              onClick={() =>
                window.open(
                  "https://buymeacoffee.com/korybantes",
                )
              }
              description={
                <Trans>Support the project by donating - thank you!</Trans>
              }
              icon={<MdPayments />}
            >
              <Trans>Donate to Gangio</Trans>
            </CategoryButton>
          </SeparatedColumn>
          <SeparatedColumn>
            <Switch fallback={null}>
              <Match when={showLoungeButton && isInLounge()}>
                <CategoryButton
                  onClick={() => navigate(`/server/${OFFICIAL_SERVER_ID}`)}
                  description={
                    <Trans>
                      You can report issues and discuss improvements with us
                      directly here.
                    </Trans>
                  }
                  icon={<MdGroups3 />}
                >
                  <Trans>Go to the Gangio Official Server</Trans>
                </CategoryButton>
              </Match>
              <Match when={showLoungeButton && !isInLounge()}>
                <CategoryButton
                  onClick={() => {
                    officialInvite()
                      .then((code) => client().api.get(`/invites/${code}`))
                      .then((invite) =>
                        PublicChannelInvite.from(client(), invite),
                      )
                      .then((invite) => openModal({ type: "invite", invite }));
                  }}
                  description={
                    <Trans>
                      You can report issues and discuss improvements with us
                      directly here.
                    </Trans>
                  }
                  icon={<MdGroups3 />}
                >
                  <Trans>Join the Gangio Official Server</Trans>
                </CategoryButton>
              </Match>
            </Switch>
            <Show when={!window.native}>
              <CategoryButton
                onClick={() => navigate("/download")}
                description={
                  <Trans>
                    Get the native desktop app for Windows and macOS.
                  </Trans>
                }
                icon={<MdDownload />}
              >
                <Trans>Download Gangio Desktop</Trans>
              </CategoryButton>
            </Show>
            <Show when={CONFIGURATION.IS_STOAT}>
              <CategoryButton
                onClick={() => navigate("/discover")}
                description={
                  <Trans>
                    Find a community based on your hobbies or interests.
                  </Trans>
                }
                icon={<MdExplore />}
              >
                <Trans>Discover Gangio</Trans>
              </CategoryButton>
            </Show>
            <CategoryButton
              onClick={() =>
                openModal({
                  type: "settings",
                  config: "user",
                  context: { page: "feedback" },
                })
              }
              description={
                <Trans>
                  Let us know how we can improve our app by giving us feedback.
                </Trans>
              }
              icon={<MdRateReview {...iconSize(22)} />}
            >
              <Trans>Give feedback on Gangio</Trans>
            </CategoryButton>
            <CategoryButton
              onClick={() => openModal({ type: "settings", config: "user" })}
              description={
                <Trans>
                  You can also click the gear icon in the bottom left.
                </Trans>
              }
              icon={<MdSettings />}
            >
              <Trans>Open settings</Trans>
            </CategoryButton>
          </SeparatedColumn>
        </Buttons>
        <Show when={IS_DEV}>
          <Button onPress={() => navigate("/dev")}>
            <Trans>Open Development Page</Trans>
          </Button>
        </Show>
      </div>
        </Body>
      </MainCol>
      <Side>
        <ActiveNow />
      </Side>
    </Base>
  );
}
