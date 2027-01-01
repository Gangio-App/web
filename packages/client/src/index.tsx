/**
 * Configure contexts and render App
 */
import "./sentry";

import { JSX, lazy, onMount } from "solid-js";
import { render } from "solid-js/web";

import { attachDevtoolsOverlay } from "@solid-devtools/overlay";
import { Navigate, Route, Router, useParams } from "@solidjs/router";
import { QueryClient, QueryClientProvider } from "@tanstack/solid-query";
import "mdui/mdui.css";
import { PublicBot, PublicChannelInvite } from "stoat.js";

import FlowCheck from "@revolt/auth/src/flows/FlowCheck";
import FlowConfirmReset from "@revolt/auth/src/flows/FlowConfirmReset";
import FlowCreate from "@revolt/auth/src/flows/FlowCreate";
import FlowDeleteAccount from "@revolt/auth/src/flows/FlowDelete";
import FlowHome from "@revolt/auth/src/flows/FlowHome";
import FlowKick from "@revolt/auth/src/flows/FlowKick";
import FlowLogin from "@revolt/auth/src/flows/FlowLogin";
import FlowResend from "@revolt/auth/src/flows/FlowResend";
import FlowReset from "@revolt/auth/src/flows/FlowReset";
import FlowVerify from "@revolt/auth/src/flows/FlowVerify";
import { ClientContext, useClient } from "@revolt/client";
import { I18nProvider } from "@revolt/i18n";
import { KeybindContext } from "@revolt/keybinds";
import { ModalContext, ModalRenderer, useModals } from "@revolt/modal";
import { VoiceContext } from "@revolt/rtc";
import { StateContext, SyncWorker, useState } from "@revolt/state";
import { FloatingManager, LoadTheme } from "@revolt/ui";
import { TagCardHost } from "@revolt/app/interface/ServerTagCard";
import { GenesisCardHost } from "@revolt/app/interface/GenesisCard";
import { GenesisGiftPopupHost } from "./interface/GenesisGiftPopup";
import { ShopGiftPopupHost } from "./interface/ShopGiftPopup";

/* @refresh reload */
import "@revolt/ui/styles";
// display face for the Genesis and Gang Shop titles
import "@fontsource/boldonse/400.css";

import AuthPage from "./Auth";
import "./index.css";
import "./channelSurfaces.css";
import "./serviceWorkerInterface";
import { UpdatePrompt } from "./UpdatePrompt";
import { BootScreen } from "./boot";

const Interface = lazy(() => import("./Interface"));
const AcceptableUse = lazy(() => import("./interface/AcceptableUse").then(m => ({ default: m.AcceptableUse })));
const CommunityGuidelines = lazy(() => import("./interface/CommunityGuidelines").then(m => ({ default: m.CommunityGuidelines })));
const Contact = lazy(() => import("./interface/Contact").then(m => ({ default: m.Contact })));
const Cookies = lazy(() => import("./interface/Cookies").then(m => ({ default: m.Cookies })));
const DevelopmentPage = lazy(() => import("./interface/Development").then(m => ({ default: m.DevelopmentPage })));
const Discover = lazy(() => import("./interface/Discover").then(m => ({ default: m.Discover })));
const DownloadPage = lazy(() => import("./interface/DownloadPage").then(m => ({ default: m.DownloadPage })));
const Friends = lazy(() => import("./interface/Friends").then(m => ({ default: m.Friends })));
const HomePage = lazy(() => import("./interface/Home").then(m => ({ default: m.HomePage })));
const Privacy = lazy(() => import("./interface/Privacy").then(m => ({ default: m.Privacy })));
const Safety = lazy(() => import("./interface/Safety").then(m => ({ default: m.Safety })));
const Shop = lazy(() => import("./interface/Shop").then(m => ({ default: m.Shop })));
const FamilyCenterInfo = lazy(() => import("./interface/FamilyCenterInfo").then(m => ({ default: m.FamilyCenterInfo })));
const MessageRequests = lazy(() => import("./interface/MessageRequests").then(m => ({ default: m.MessageRequests })));
const BuyGangCoins = lazy(() => import("./interface/Genesis").then(m => ({ default: m.BuyGangCoins })));
const GangCoins = lazy(() => import("./interface/GangCoins").then(m => ({ default: m.GangCoins })));
const Genesis = lazy(() => import("./interface/Genesis").then(m => ({ default: m.Genesis })));
const ServerHome = lazy(() => import("./interface/ServerHome").then(m => ({ default: m.ServerHome })));
const PaidServices = lazy(() => import("./interface/PaidServices").then(m => ({ default: m.PaidServices })));
const Terms = lazy(() => import("./interface/Terms").then(m => ({ default: m.Terms })));
const ChannelPage = lazy(() => import("./interface/channels/ChannelPage").then(m => ({ default: m.ChannelPage })));

attachDevtoolsOverlay();

/**
 * Redirect PWA start to the last active path
 */
function PWARedirect() {
  const state = useState();
  return <Navigate href={state.layout.getLastActivePath()} />;
}

/**
 * Open settings and redirect to last active path
 */
function SettingsRedirect(props: { bots?: boolean } = {}) {
  const { openModal } = useModals();

  onMount(() => openModal({ type: "settings", config: "user", ...(props.bots ? { context: { page: "bots" } } : {}) }));
  return <PWARedirect />;
}

/**
 * Open invite and redirect to last active path
 */
function InviteRedirect() {
  const params = useParams();
  const client = useClient();
  const { openModal, showError } = useModals();

  onMount(() => {
    if (params.code) {
      // a vanity name (my-server) maps to a real invite code first
      fetch(`/api/social/public/vanity/${encodeURIComponent(params.code.toLowerCase())}`)
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
        .then((v: { invite?: string } | null) =>
          client()
            // TODO: add a helper to stoat.js for this
            .api.get(`/invites/${(v?.invite ?? params.code) as ""}`),
        )
        .then((invite) => PublicChannelInvite.from(client(), invite))
        .then((invite) => openModal({ type: "invite", invite }))
        .catch(showError);
    }
  });

  return <PWARedirect />;
}

/**
 * Open bot invite and redirect to last active path
 */
function BotRedirect() {
  const params = useParams();
  const client = useClient();
  const { openModal, showError } = useModals();

  onMount(() => {
    if (params.code) {
      client()
        // TODO: add a helper to stoat.js for this
        .api.get(`/bots/${params.code as ""}/invite`)
        .then((invite) => new PublicBot(client(), invite))
        .then((invite) => openModal({ type: "add_bot", invite }))
        .catch(showError);
    }
  });

  return <PWARedirect />;
}

function MountContext(props: { children?: JSX.Element }) {
  const state = useState();

  /**
   * Tanstack Query client
   */
  const client = new QueryClient();

  return (
    <KeybindContext>
      <ModalContext>
        <ClientContext state={state}>
          <I18nProvider>
            <VoiceContext>
              <QueryClientProvider client={client}>
                {props.children}
                <ModalRenderer />
                <FloatingManager />
                <TagCardHost />
                <GenesisCardHost />
                <GenesisGiftPopupHost />
                <ShopGiftPopupHost />
                <UpdatePrompt />
                <BootScreen />
              </QueryClientProvider>
            </VoiceContext>
          </I18nProvider>
          <SyncWorker />
        </ClientContext>
      </ModalContext>
    </KeybindContext>
  );
}

render(
  () => (
    <StateContext>
      <Router root={MountContext}>
        <Route path="/login" component={AuthPage as never}>
          <Route path="/delete/:token" component={FlowDeleteAccount} />
          <Route path="/check" component={FlowCheck} />
          <Route path="/create" component={FlowCreate} />
          <Route path="/create/:code" component={FlowCreate} />
          <Route path="/auth" component={FlowLogin} />
          <Route path="/kick/:status?" component={FlowKick} />
          <Route path="/resend" component={FlowResend} />
          <Route path="/reset" component={FlowReset} />
          <Route path="/verify/:token" component={FlowVerify} />
          <Route path="/reset/:token" component={FlowConfirmReset} />
          <Route path="/*" component={FlowHome} />
        </Route>
        <Route path="/privacy" component={Privacy as never} />
        <Route path="/terms" component={Terms as never} />
        <Route path="/paid-services" component={PaidServices as never} />
        <Route path="/terms/paid-services" component={PaidServices as never} />
        <Route path="/cookies" component={Cookies as never} />
        <Route path="/acceptable-use" component={AcceptableUse as never} />
        <Route path="/guidelines" component={CommunityGuidelines as never} />
        <Route path="/safety" component={Safety as never} />
        <Route path="/contact" component={Contact as never} />
        <Route path="/download" component={DownloadPage as never} />
        <Route path="/downloads" component={DownloadPage as never} />
        <Route path="/" component={Interface as never}>
          <Route path="/pwa" component={PWARedirect} />
          <Route path="/dev" component={DevelopmentPage} />
          <Route path="/discover/*" component={Discover} />
          <Route path="/settings" component={() => <SettingsRedirect />} />
          <Route path="/settings/bots" component={() => <SettingsRedirect bots />} />
          <Route path="/invite/:code" component={InviteRedirect} />
          <Route path="/bot/:code" component={BotRedirect} />
          <Route path="/friends" component={Friends} />
          <Route path="/message-requests" component={MessageRequests} />
          <Route path="/shop" component={Shop} />
          <Route path="/shop/stickers" component={Shop} />
          <Route path="/shop/:bundle" component={Shop} />
          <Route path="/gang-coins/buy" component={BuyGangCoins} />
          <Route path="/gang-coins" component={GangCoins} />
          <Route path="/genesis" component={Genesis} />
          <Route path="/family-center" component={FamilyCenterInfo} />
          <Route path="/server/:server/*">
            <Route path="/channel/:channel/*" component={ChannelPage} />
            <Route path="/*" component={ServerHome} />
          </Route>
          <Route path="/channel/:channel/*" component={ChannelPage} />
          <Route path="/*" component={HomePage} />
        </Route>
      </Router>

      <LoadTheme />
      {/* <ReportBug /> */}
    </StateContext>
  ),
  document.getElementById("root") as HTMLElement,
);
