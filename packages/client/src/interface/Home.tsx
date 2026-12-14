import { JSX, Show } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { PublicChannelInvite } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { IS_DEV, useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { Button, Header, iconSize } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import MdHome from "@material-design-icons/svg/filled/home.svg?component-solid";

import Wordmark from "../../public/assets/web/wordmark.svg?component-solid";

import { HeaderIcon } from "./common/CommonHeader";

const OFFICIAL_SERVER_ID = "01M9AM86F4VSJHW1QYPPWW9HB9";

/**
 * Home page: the Gangio wordmark and everything you can do from here
 */
export function HomePage() {
  const { openModal } = useModals();
  const navigate = useNavigate();
  const client = useClient();

  const isInOfficial = () => client()!.servers.get(OFFICIAL_SERVER_ID) !== undefined;

  async function openOfficial() {
    if (isInOfficial()) return navigate(`/server/${OFFICIAL_SERVER_ID}`);
    // the invite is set in the admin panel (Onboarding)
    const code = await fetch("/api/news/public/onboarding")
      .then((r) => r.json())
      .then((d: { invite?: string | null }) => d.invite || "gangio")
      .catch(() => "gangio");
    const invite = await client().api.get(`/invites/${code}`);
    openModal({ type: "invite", invite: PublicChannelInvite.from(client(), invite) });
  }

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <MdHome {...iconSize(22)} />
        </HeaderIcon>
        <Trans>Home</Trans>
      </Header>
      <div use:scrollable={{ class: scroller }}>
        <Page>
          <Top>
            <Wordmark class={css({ width: "170px", fill: "var(--md-sys-color-on-surface)" })} />
            <p>
              <Trans>Hang out with your friends, your way.</Trans>
            </p>
          </Top>

          <Grid>
            <div class="col">
              <Tile
                icon={<Symbol size={22} fill>add_circle</Symbol>}
                title={<Trans>Create a group or server</Trans>}
                text={<Trans>Invite all of your friends, some cool bots, and throw a big party.</Trans>}
                onClick={() => openModal({ type: "create_group_or_server", client: client()! })}
              />
              <Tile
                tone="accent"
                icon={<Symbol size={22} fill>person_add</Symbol>}
                title={<Trans>Invite friends, earn badges</Trans>}
                text={<Trans>Share your invite link and unlock exclusive Genesis profile badges.</Trans>}
                onClick={() => openModal({ type: "settings", config: "user", context: { page: "referrals" } })}
              />
              <Tile
                icon={<GangCoin size={22} />}
                title={<Trans>What are Gang Coins?</Trans>}
                text={<Trans>Earn coins by hanging out and spend them on frames, name styles, gifts and boosts.</Trans>}
                onClick={() => navigate("/gang-coins")}
              />
              <Tile
                tone="warm"
                icon={<Symbol size={22} fill>favorite</Symbol>}
                title={<Trans>Donate to Gangio</Trans>}
                text={<Trans>Support the project by donating - thank you!</Trans>}
                onClick={() => window.open("https://buymeacoffee.com/korybantes")}
              />
            </div>
            <div class="col">
              <Tile
                icon={<Symbol size={22} fill>groups_3</Symbol>}
                title={
                  <Show when={isInOfficial()} fallback={<Trans>Join the Gangio Official Server</Trans>}>
                    <Trans>Go to the Gangio Official Server</Trans>
                  </Show>
                }
                text={<Trans>You can report issues and discuss improvements with us directly here.</Trans>}
                onClick={() => void openOfficial()}
              />
              <Show when={!window.native}>
                <Tile
                  icon={<Symbol size={22} fill>download</Symbol>}
                  title={<Trans>Download Gangio Desktop</Trans>}
                  text={<Trans>Get the native desktop app for Windows and macOS.</Trans>}
                  onClick={() => navigate("/download")}
                />
              </Show>
              <Show when={CONFIGURATION.IS_STOAT}>
                <Tile
                  icon={<Symbol size={22} fill>explore</Symbol>}
                  title={<Trans>Discover Gangio</Trans>}
                  text={<Trans>Find a community based on your hobbies or interests.</Trans>}
                  onClick={() => navigate("/discover")}
                />
              </Show>
              <Tile
                icon={<Symbol size={22} fill>rate_review</Symbol>}
                title={<Trans>Give feedback on Gangio</Trans>}
                text={<Trans>Let us know how we can improve our app by giving us feedback.</Trans>}
                onClick={() => openModal({ type: "settings", config: "user", context: { page: "feedback" } })}
              />
              <Tile
                icon={<Symbol size={22} fill>settings</Symbol>}
                title={<Trans>Open settings</Trans>}
                text={<Trans>You can also click the gear icon in the bottom left.</Trans>}
                onClick={() => openModal({ type: "settings", config: "user" })}
              />
            </div>
          </Grid>

          <Show when={IS_DEV}>
            <Button onPress={() => navigate("/dev")}>
              <Trans>Open Development Page</Trans>
            </Button>
          </Show>
        </Page>
      </div>
    </Base>
  );
}

function Tile(props: {
  icon: JSX.Element;
  title: JSX.Element;
  text: JSX.Element;
  tone?: "accent" | "warm";
  onClick: () => void;
}) {
  return (
    <button type="button" class="tile" data-tone={props.tone} onClick={() => props.onClick()}>
      <span class="icon">{props.icon}</span>
      <span class="body">
        <strong>{props.title}</strong>
        <span>{props.text}</span>
      </span>
      <span class="go">
        <Symbol size={20}>chevron_right</Symbol>
      </span>
    </button>
  );
}

const Base = styled("div", {
  base: {
    width: "100%",
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    color: "var(--md-sys-color-on-surface)",
  },
});

const scroller = css({ flexGrow: 1, minHeight: 0 });

const Page = styled("div", {
  base: {
    boxSizing: "border-box",
    width: "100%",
    maxWidth: "820px",
    minHeight: "100%",
    margin: "0 auto",
    padding: "48px 24px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: "32px",
    animation: "gangioFadeUp 0.3s ease-out both",
    "@media (max-width: 768px)": { padding: "24px 14px", justifyContent: "flex-start" },
  },
});

const Top = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    "& p": { margin: 0, fontSize: "15px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
    "@media (max-width: 768px)": { gridTemplateColumns: "1fr" },
    "& .col": { display: "flex", flexDirection: "column", gap: "10px" },
    "& .tile": {
      all: "unset",
      cursor: "pointer",
      boxSizing: "border-box",
      display: "flex",
      alignItems: "center",
      gap: "14px",
      padding: "14px 14px 14px 16px",
      minHeight: "84px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container)",
      border: "1px solid color-mix(in srgb, var(--md-sys-color-outline) 16%, transparent)",
      transition: "background 0.15s, transform 0.15s, border-color 0.15s",
      _hover: {
        background: "var(--md-sys-color-surface-container-high)",
        transform: "translateY(-1px)",
        borderColor: "color-mix(in srgb, var(--md-sys-color-primary) 40%, transparent)",
      },
    },
    "& .icon": {
      flexShrink: 0,
      width: "42px",
      height: "42px",
      display: "grid",
      placeItems: "center",
      borderRadius: "12px",
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& .body": { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "3px" },
    "& .body strong": { fontSize: "15px", fontWeight: 700 },
    "& .body span": { fontSize: "13px", lineHeight: 1.4, color: "var(--md-sys-color-on-surface-variant)" },
    "& .go": {
      color: "var(--md-sys-color-on-surface-variant)",
      opacity: 0,
      transform: "translateX(-4px)",
      transition: "opacity 0.15s, transform 0.15s",
    },
    "& .tile:hover .go": { opacity: 1, transform: "none" },
    "& .tile[data-tone=accent]": {
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, var(--md-sys-color-surface-container))",
      borderColor: "color-mix(in srgb, var(--md-sys-color-primary) 35%, transparent)",
    },
    "& .tile[data-tone=accent] .icon": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
    },
    "& .tile[data-tone=warm]": {
      background: "color-mix(in srgb, #f472b6 10%, var(--md-sys-color-surface-container))",
      borderColor: "color-mix(in srgb, #f472b6 30%, transparent)",
    },
    "& .tile[data-tone=warm] .icon": {
      color: "#f472b6",
      background: "color-mix(in srgb, #f472b6 16%, transparent)",
    },
  },
});
