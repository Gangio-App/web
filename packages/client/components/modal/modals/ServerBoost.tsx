import { Trans } from "@lingui-solid/solid/macro";

import { ServerBoost } from "@revolt/app/interface/settings/server/Boost";
import { Dialog, DialogProps } from "@revolt/ui";

import { Modals } from "../types";

/**
 * Boost a server (opened from the server banner)
 */
export function ServerBoostModal(
  props: DialogProps & Modals & { type: "server_boost" },
) {
  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Server Boost</Trans>}
      minWidth={680}
      fitViewport
    >
      <ServerBoost server={props.server} />
    </Dialog>
  );
}
