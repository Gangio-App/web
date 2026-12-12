import { Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { PublicChannelInvite } from "stoat.js";
import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { IS_DEV, useClient } from "@revolt/client";
import { createMfaResource } from "@revolt/client/resources";
import { CONFIGURATION } from "@revolt/common";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { Button, Header, iconSize, main } from "@revolt/ui";

import MdHome from "@material-design-icons/svg/filled/home.svg?component-solid";

import Wordmark from "../../public/assets/web/wordmark.svg?component-solid";

import {
  SettingsCard,
  SettingsRow,
} from "@revolt/app/interface/settings/_layout/Rows";

import { HeaderIcon } from "./common/CommonHeader";

/**
 * Base layout of the home page (i.e. the header/background)
 */
const Base = styled("div", {
  base: {
    width: "100%",
    display: "flex",
    flexDirection: "column",

    color: "var(--md-sys-color-on-surface)",
  },
});

/**
 * Layout of the content as a whole
 */
const content = cva({
  base: {
    ...main.raw(),

    padding: "40px 20px 56px",

    alignItems: "center",
    justifyContent: "flex-start",
  },
});

/**
 * Centred column that holds the wordmark and the setting cards
 */
const Page = styled("div", {
  base: {
    width: "100%",
    maxWidth: "760px",
    display: "flex",
    flexDirection: "column",
    gap: "28px",
    animation: "gangioFadeUp 0.32s cubic-bezier(.22,1,.36,1)",
    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
  },
});

/**
 * Wordmark + one line of help
 */
const Intro = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "8px",
    paddingBottom: "4px",
  },
});

const IntroText = styled("p", {
  base: {
    margin: 0,
    maxWidth: "420px",
    fontSize: "13.5px",
    lineHeight: 1.5,
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

/**
 * One titled group of rows
 */
const Group = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
  },
});

const GroupHead = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
});

const GroupLabel = styled("h2", {
  base: {
    margin: 0,
    fontSize: "20px",
    fontWeight: 800,
    letterSpacing: "-0.01em",
  },
});

const GroupHint = styled("p", {
  base: {
    margin: 0,
    fontSize: "13.5px",
    lineHeight: 1.45,
    color: "var(--md-sys-color-on-surface-variant)",
  },
});

/**
 * Home page
 */
export function HomePage() {
  const { openModal } = useModals();
  const navigate = useNavigate();
  const client = useClient();
  const mfa = createMfaResource();
  const twoFactorOff = () =>
    !mfa.isLoading && !!mfa.data && !mfa.data.authenticatorEnabled;

  // Gangio Official Server: go to it if the user is a member, otherwise
  // offer to join through its permanent invite.
  const OFFICIAL_SERVER_ID = "01M9AM86F4VSJHW1QYPPWW9HB9";
  const OFFICIAL_INVITE = "Testers";
  const showLoungeButton = true;
  const isInLounge = () =>
    client()!.servers.get(OFFICIAL_SERVER_ID) !== undefined;

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <MdHome {...iconSize(22)} />
        </HeaderIcon>
        <Trans>Home</Trans>
      </Header>
      <div use:scrollable={{ class: content() }}>
        <Page>
          <Intro>
            <Wordmark
              class={css({
                width: "148px",
                fill: "var(--md-sys-color-on-surface)",
              })}
            />
            <IntroText>
              <Trans>
                Everything you need to start, in one place.
              </Trans>
            </IntroText>
          </Intro>

          <Group>
            <GroupHead>
              <GroupLabel>
                <Trans>Start here</Trans>
              </GroupLabel>
              <GroupHint>
                <Trans>Make a space and bring your friends in.</Trans>
              </GroupHint>
            </GroupHead>
            <SettingsCard>
              <SettingsRow
                icon="add_circle"
                title={<Trans>Create a group or server</Trans>}
                description={
                  <Trans>
                    Invite all of your friends, some cool bots, and throw a big
                    party.
                  </Trans>
                }
                chevron
                onClick={() =>
                  openModal({
                    type: "create_group_or_server",
                    client: client()!,
                  })
                }
              />
              <SettingsRow
                icon="person_add"
                title={<Trans>Invite friends, earn badges</Trans>}
                description={
                  <Trans>
                    Share your invite link and unlock exclusive Genesis profile
                    badges.
                  </Trans>
                }
                chevron
                onClick={() =>
                  openModal({
                    type: "settings",
                    config: "user",
                    context: { page: "referrals" },
                  })
                }
              />
              <SettingsRow
                icon="paid"
                title={<Trans>What are Gang Coins?</Trans>}
                description={
                  <Trans>
                    Earn coins by hanging out and spend them on frames, name
                    styles, gifts and boosts.
                  </Trans>
                }
                chevron
                onClick={() => navigate("/gang-coins")}
              />
            </SettingsCard>
          </Group>

          <Show when={twoFactorOff()}>
            <Group>
              <GroupHead>
                <GroupLabel>
                  <Trans>Keep your account safe</Trans>
                </GroupLabel>
                <GroupHint>
                  <Trans>One extra step at login. One minute to set up.</Trans>
                </GroupHint>
              </GroupHead>
              <SettingsCard>
                <SettingsRow
                  icon="shield_person"
                  tone="amber"
                  title={<Trans>Turn on two-factor authentication</Trans>}
                  description={
                    <Trans>
                      Even if someone learns your password, they can't get into
                      your account without the code from your phone.
                    </Trans>
                  }
                  chevron
                  onClick={() =>
                    openModal({
                      type: "settings",
                      config: "user",
                      context: { page: "account" },
                    })
                  }
                />
              </SettingsCard>
            </Group>
          </Show>

          <Group>
            <GroupHead>
              <GroupLabel>
                <Trans>Community</Trans>
              </GroupLabel>
              <GroupHint>
                <Trans>Find people and tell us what to build next.</Trans>
              </GroupHint>
            </GroupHead>
            <SettingsCard>
              <Switch fallback={null}>
                <Match when={showLoungeButton && isInLounge()}>
                  <SettingsRow
                    icon="groups"
                    title={<Trans>Go to the Gangio Official Server</Trans>}
                    description={
                      <Trans>
                        You can report issues and discuss improvements with us
                        directly here.
                      </Trans>
                    }
                    chevron
                    onClick={() => navigate(`/server/${OFFICIAL_SERVER_ID}`)}
                  />
                </Match>
                <Match when={showLoungeButton && !isInLounge()}>
                  <SettingsRow
                    icon="groups"
                    title={<Trans>Join the Gangio Official Server</Trans>}
                    description={
                      <Trans>
                        You can report issues and discuss improvements with us
                        directly here.
                      </Trans>
                    }
                    chevron
                    onClick={() => {
                      client()
                        .api.get(`/invites/${OFFICIAL_INVITE}`)
                        .then((invite) =>
                          PublicChannelInvite.from(client(), invite),
                        )
                        .then((invite) =>
                          openModal({ type: "invite", invite }),
                        );
                    }}
                  />
                </Match>
              </Switch>
              <Show when={CONFIGURATION.IS_STOAT}>
                <SettingsRow
                  icon="explore"
                  title={<Trans>Discover Gangio</Trans>}
                  description={
                    <Trans>
                      Find a community based on your hobbies or interests.
                    </Trans>
                  }
                  chevron
                  onClick={() => navigate("/discover")}
                />
              </Show>
              <SettingsRow
                icon="rate_review"
                title={<Trans>Give feedback on Gangio</Trans>}
                description={
                  <Trans>
                    Let us know how we can improve our app by giving us
                    feedback.
                  </Trans>
                }
                chevron
                onClick={() =>
                  openModal({
                    type: "settings",
                    config: "user",
                    context: { page: "feedback" },
                  })
                }
              />
            </SettingsCard>
          </Group>

          <Group>
            <GroupHead>
              <GroupLabel>
                <Trans>Take it with you</Trans>
              </GroupLabel>
              <GroupHint>
                <Trans>The app runs on every screen you own.</Trans>
              </GroupHint>
            </GroupHead>
            <SettingsCard>
              <Show when={!window.native}>
                <SettingsRow
                  icon="download"
                  title={<Trans>Download Gangio Desktop</Trans>}
                  description={
                    <Trans>
                      Get the native desktop app for Windows and macOS.
                    </Trans>
                  }
                  chevron
                  onClick={() => navigate("/download")}
                />
              </Show>
              <SettingsRow
                icon="volunteer_activism"
                title={<Trans>Donate to Gangio</Trans>}
                description={
                  <Trans>Support the project by donating - thank you!</Trans>
                }
                chevron
                onClick={() =>
                  window.open("https://buymeacoffee.com/korybantes")
                }
              />
            </SettingsCard>
          </Group>

          <Group>
            <GroupHead>
              <GroupLabel>
                <Trans>Your account</Trans>
              </GroupLabel>
              <GroupHint>
                <Trans>Profile, privacy, themes and more.</Trans>
              </GroupHint>
            </GroupHead>
            <SettingsCard>
              <SettingsRow
                icon="settings"
                title={<Trans>Open settings</Trans>}
                description={
                  <Trans>
                    You can also click the gear icon in the bottom left.
                  </Trans>
                }
                chevron
                onClick={() => openModal({ type: "settings", config: "user" })}
              />
            </SettingsCard>
          </Group>

          <Show when={IS_DEV}>
            <div class={css({ display: "flex", justifyContent: "center" })}>
              <Button onPress={() => navigate("/dev")}>
                <Trans>Open Development Page</Trans>
              </Button>
            </div>
          </Show>
        </Page>
      </div>
    </Base>
  );
}
