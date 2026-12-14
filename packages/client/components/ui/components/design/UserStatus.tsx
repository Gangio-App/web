import { Show } from "solid-js";

import type { API } from "stoat.js";

import { isOnMobile } from "@revolt/common/lib/mobilePresence";

export type Props = {
  /**
   * User we are dealing with
   * @default Invisible
   */
  status?: API.Presence;
  /**
   * Whose status this is: people on the phone app get a phone instead of the
   * dot while they show as online
   */
  userId?: string;
};

/**
 * Overlays user status in current SVG
 */
const UserStatusGraphic = (props: Props) => {
  /**
   * Convert status to lower case
   */
  const statusLowercase = () => props.status?.toLowerCase() ?? "invisible";
  const phone = () => !!props.status && props.status !== "Invisible" && isOnMobile(props.userId);

  return (
    <Show
      when={phone()}
      fallback={
        <circle
          cx="27"
          cy="27"
          r="5"
          fill={`var(--brand-presence-${statusLowercase()})`}
          mask={`url(#accessible-status-${statusLowercase()})`}
        />
      }
    >
      <rect
        x="24"
        y="21.6"
        width="6"
        height="10"
        rx="1.4"
        fill={`var(--brand-presence-${statusLowercase()})`}
        mask="url(#status-mobile)"
      />
    </Show>
  );
};

/**
 * Stand-alone user status element
 */
export function UserStatus(props: Props & { size: string }) {
  return (
    <svg viewBox="22 22 10 10" height={props.size} style={{ overflow: "visible" }}>
      <UserStatusGraphic {...props} />
    </svg>
  );
}

UserStatus.Graphic = UserStatusGraphic;
