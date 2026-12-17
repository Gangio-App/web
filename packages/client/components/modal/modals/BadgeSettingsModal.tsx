import { Trans } from "@lingui-solid/solid/macro";

import { BadgeSettings } from "@revolt/app/interface/settings/user/profile/BadgeSettings";
import { Dialog, DialogProps } from "@revolt/ui";

import { Modals } from "../types";

import { CreateSheet } from "./CreateSheet";

/**
 * Edit badges in the CreateSheet layout: preview, tiles to drag, hide and reorder
 */
export function BadgeSettingsModal(props: DialogProps & Modals & { type: "badge_settings" }) {
  return (
    <Dialog show={props.show} onClose={props.onClose} padding={24}>
      <CreateSheet
        icon="military_tech"
        title={<Trans>Customize your badges</Trans>}
        subtitle={<Trans>Drag a badge to change its place. Hide the ones you do not want others to see.</Trans>}
        submitText={<Trans>Done</Trans>}
        canSubmit
        cancelText={null}
        onCancel={props.onClose}
        onSubmit={props.onClose}
      >
        <BadgeSettings />
      </CreateSheet>
    </Dialog>
  );
}
