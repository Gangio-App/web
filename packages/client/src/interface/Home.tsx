import { Show, createSignal } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { PublicChannelInvite } from "stoat.js";
import "./Home.css";

import { IS_DEV, useClient } from "@revolt/client";
import { CONFIGURATION } from "@revolt/common";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import {
  Button,
  Header,
  iconSize,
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
  const [opening, setOpening] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const isInLounge = () =>
    client()!.servers.get(OFFICIAL_SERVER_ID) !== undefined;

  async function openCommunity() {
    if (isInLounge()) return navigate(`/server/${OFFICIAL_SERVER_ID}`);
    if (opening()) return;
    setOpening(true);
    setFailed(false);
    try {
      const code = await officialInvite();
      const invite = await client().api.get(`/invites/${code}`);
      openModal({ type: "invite", invite: PublicChannelInvite.from(client(), invite) });
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  }

  return (
    <div class="gangio-home">
      <div class="home-center">
        <Header placement="primary">
          <HeaderIcon><MdHome {...iconSize(22)} /></HeaderIcon>
          <Trans>Home</Trans>
        </Header>
        <div class="home-viewport">
          <div class="home-board">
            <Wordmark class="home-logo" />
            <div class="home-links">
              <button onClick={() => openModal({ type: "create_group_or_server", client: client()! })}>
                <MdAddCircle /><Trans>Create a group or server</Trans>
              </button>
              <button onClick={() => openModal({ type: "settings", config: "user", context: { page: "referrals" } })}>
                <MdPersonAdd /><Trans>Invite friends, earn badges</Trans>
              </button>
              <button disabled={opening()} onClick={openCommunity}>
                <MdGroups3 />
                <Show when={!failed()} fallback={<span role="alert">Invite unavailable. Retry</span>}>
                  <Show when={isInLounge()} fallback={<Trans>Join the Gangio Official Server</Trans>}>
                    <Trans>Go to the Gangio Official Server</Trans>
                  </Show>
                </Show>
              </button>
              <Show when={CONFIGURATION.IS_STOAT}>
                <button onClick={() => navigate("/discover")}><MdExplore /><Trans>Discover Gangio</Trans></button>
              </Show>
              <button onClick={() => navigate("/gang-coins")}><span><GangCoin size={22} /></span><Trans>What are Gang Coins?</Trans></button>
              <Show when={!window.native}>
                <button onClick={() => navigate("/download")}><MdDownload /><Trans>Download Gangio Desktop</Trans></button>
              </Show>
              <button onClick={() => openModal({ type: "settings", config: "user", context: { page: "feedback" } })}>
                <MdRateReview /><Trans>Give feedback on Gangio</Trans>
              </button>
              <button onClick={() => window.open("https://buymeacoffee.com/korybantes", "_blank", "noopener,noreferrer")}>
                <MdPayments /><Trans>Donate to Gangio</Trans>
              </button>
              <button onClick={() => openModal({ type: "settings", config: "user" })}>
                <MdSettings /><Trans>Open settings</Trans>
              </button>
            </div>
            <Show when={IS_DEV}>
              <Button onPress={() => navigate("/dev")}><Trans>Open Development Page</Trans></Button>
            </Show>
          </div>
        </div>
      </div>
      <aside class="home-live" data-activity-panel=""><ActiveNow /></aside>
    </div>
  );
}
