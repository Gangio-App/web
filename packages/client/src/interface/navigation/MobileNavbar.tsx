import { Show } from "solid-js";
import { useUser } from "@revolt/client";
import { useNavigate, useLocation } from "@revolt/routing";
import { useModals } from "@revolt/modal";
import { useVoice } from "@revolt/rtc";
import { Avatar, iconSize } from "@revolt/ui";
import { Trans } from "@lingui-solid/solid/macro";
import Home from "@material-design-icons/svg/filled/home.svg?component-solid";
import Notifications from "@material-design-icons/svg/outlined/notifications.svg?component-solid";
import Voice from "@material-design-icons/svg/filled/volume_up.svg?component-solid";
import "./mobileMenu.css";

export function MobileNavbar(props: { browsing: boolean; onBrowse: (open: boolean) => void }) {
  const user = useUser();
  const voice = useVoice();
  const navigate = useNavigate();
  const location = useLocation();
  const { openModal } = useModals();
  function home() {
    if (location.pathname.startsWith("/server/") || location.pathname.startsWith("/discover")) {
      navigate("/app");
      props.onBrowse(true);
      return;
    }
    props.onBrowse(!props.browsing);
  }
  return (
    <nav class="phone-nav" aria-label="Gangio">
      <button type="button" onClick={home} aria-expanded={props.browsing}
        aria-current={props.browsing || location.pathname === "/app" ? "page" : undefined}>
        <Home {...iconSize(24)} /><Trans>Home</Trans>
      </button>
      <Show when={voice.channel()}>{channel => (
        <button type="button" class="active-call" onClick={() => {
          const c = channel();
          props.onBrowse(false);
          navigate(c.serverId ? `/server/${c.serverId}/channel/${c.id}` : `/channel/${c.id}`);
        }}>
          <Voice {...iconSize(24)} /><Trans>Voice</Trans>
        </button>
      )}</Show>
      <button type="button" onClick={() => openModal({ type: "inbox" })}>
        <Notifications {...iconSize(24)} /><Trans>Notifications</Trans>
      </button>
      <button type="button" onClick={() => openModal({ type: "settings", config: "user", context: {page:"account"} as never })}>
        <Avatar size={24} src={user()?.avatarURL} fallback={user()?.username} /><Trans>You</Trans>
      </button>
    </nav>
  );
}
