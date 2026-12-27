import { Trans } from "@lingui-solid/solid/macro";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Column } from "@revolt/ui";

import { SettingsCard, SettingsRow } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";
import { useSettingsNavigation } from "../../Settings";

import { UserProfileEditor } from "./UserProfileEditor";
import { GradientEditor } from "@revolt/common/lib/ProfileDetails";

/**
 * Edit profile: the editable profile card, then one row per customisation that opens in its own window
 */
export function EditProfile() {
  const client = useClient();
  const { openModal } = useModals();
  const { navigate } = useSettingsNavigation();

  return (
    <Column gap="lg">
      <UserProfileEditor user={client().user!} />

      <SettingsSection
        id="badges"
        title={<Trans>Badges</Trans>}
        description={<Trans>Choose which of your badges appear on your profile and in what order.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="military_tech"
            title={<Trans>Edit badges</Trans>}
            description={<Trans>Show, hide and reorder your badges. See the badges you can get.</Trans>}
            chevron
            onClick={() => openModal({ type: "badge_settings" })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="customization" title={<Trans>Profile customization</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="auto_awesome"
            title={<Trans>Open profile customization</Trans>}
            description={<Trans>Frames, effects, nameplates, name styles, server tags and typing vibes, with a live preview.</Trans>}
            chevron
            onClick={() => navigate("decorations")}
          />
          <SettingsRow
            icon="palette"
            title={<Trans>Profile gradient</Trans>}
            below={<GradientEditor user={client().user!} />}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="servers" title={<Trans>Server profiles</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="groups"
            title={<Trans>Server identities</Trans>}
            description={<Trans>Use a different name and avatar in each server.</Trans>}
            chevron
            onClick={() => openModal({ type: "profile_customize", section: "servers" })}
          />
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}
