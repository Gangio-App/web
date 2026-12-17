/**
 * Configure contexts and render App
 */
import "./sentry";

import { JSX, onMount } from "solid-js";
import { render } from "solid-js/web";

import { attachDevtoolsOverlay } from "@solid-devtools/overlay";
import { Navigate, Route, Router, useParams } from "@solidjs/router";
import { QueryClient, QueryClientProvider } from "@tanstack/solid-query";
import "material-symbols";
import "mdui/mdui.css";
import { PublicBot, PublicChannelInvite } from "stoat.js";

import FlowCheck from "@revolt/auth/src/flows/FlowCheck";
import FlowConfirmReset from "@revolt/auth/src/flows/FlowConfirmReset";
import FlowCreate from "@revolt/auth/src/flows/FlowCreate";
import FlowDeleteAccount from "@revolt/auth/src/flows/FlowDelete";
import FlowHome from "@revolt/auth/src/flows/FlowHome";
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

/* @refresh reload */
import "@revolt/ui/styles";
// display face for the Genesis and Gang Shop titles
import "@fontsource/boldonse/400.css";

import AuthPage from "./Auth";
import Interface from "./Interface";
import "./index.css";
import { AcceptableUse } from "./interface/AcceptableUse";
import { CommunityGuidelines } from "./interface/CommunityGuidelines";
import { Contact } from "./interface/Contact";
import { Cookies } from "./interface/Cookies";
import { DevelopmentPage } from "./interface/Development";
import { Discover } from "./interface/Discover";
import { DownloadPage } from "./interface/DownloadPage";
import { Friends } from "./interface/Friends";
import { HomePage } from "./interface/Home";
import { Privacy } from "./interface/Privacy";
import { Safety } from "./interface/Safety";
import { Shop } from "./interface/Shop";
import { FamilyCenterInfo } from "./interface/FamilyCenterInfo";
import { MessageRequests } from "./interface/MessageRequests";
import { GangCoins } from "./interface/GangCoins";
import { Genesis } from "./interface/Genesis";
import { ServerHome } from "./interface/ServerHome";
import { PaidServices } from "./interface/PaidServices";
import { Terms } from "./interface/Terms";
import { ChannelPage } from "./interface/channels/ChannelPage";
import "./serviceWorkerInterface";
import { UpdatePrompt } from "./UpdatePrompt";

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
function SettingsRedirect() {
  const { openModal } = useModals();

  onMount(() => openModal({ type: "settings", config: "user" }));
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
                <UpdatePrompt />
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
          <Route path="/settings" component={SettingsRedirect} />
          <Route path="/invite/:code" component={InviteRedirect} />
          <Route path="/bot/:code" component={BotRedirect} />
          <Route path="/friends" component={Friends} />
          <Route path="/message-requests" component={MessageRequests} />
          <Route path="/shop" component={Shop} />
          <Route path="/shop/:bundle" component={Shop} />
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
