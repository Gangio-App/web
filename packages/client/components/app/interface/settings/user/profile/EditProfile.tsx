import { createResource } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";

import { useClient } from "@revolt/client";
import { fetchShop } from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Column } from "@revolt/ui";

import { SettingsCard, SettingsRow } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";
import { useSettingsNavigation } from "../../Settings";

import { openDecorationsOn } from "./Decorations";
import { UserProfileEditor } from "./UserProfileEditor";

/**
 * Edit profile: the editable profile card, then one row per customisation that opens in its own window
 */
export function EditProfile() {
  const client = useClient();
  const state = useState();
  const { openModal } = useModals();
  const { navigate } = useSettingsNavigation();

  const [shop] = createResource(() => fetchShop(state.auth.getSession()?.token).catch(() => null));
  const itemName = (id?: string | null) => shop()?.items.find((i) => i.id === id)?.name;

  const frame = () => itemName(shop()?.equipped);
  const nameStyle = () =>
    [itemName(shop()?.name_style.effect), itemName(shop()?.name_style.font)].filter(Boolean).join(" · ");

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
            onClick={() => openModal({ type: "profile_customize", section: "badges" })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="decorations"
        title={<Trans>Decorations</Trans>}
        description={<Trans>Frames, name styles, server tags and typing vibes.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="account_circle"
            title={<Trans>Avatar frame</Trans>}
            description={frame() ?? <Trans>None</Trans>}
            chevron
            onClick={() => openModal({ type: "profile_customize", section: "frame" })}
          />
          <SettingsRow
            icon="format_color_text"
            title={<Trans>Name style</Trans>}
            description={nameStyle() || <Trans>Default</Trans>}
            chevron
            onClick={() => openModal({ type: "profile_customize", section: "name" })}
          />
          <SettingsRow
            icon="keyboard"
            title={<Trans>Typing Vibe</Trans>}
            description={<Trans>What others see while you type.</Trans>}
            chevron
            onClick={() => openModal({ type: "profile_customize", section: "vibe" })}
          />
          <SettingsRow
            icon="sell"
            title={<Trans>Server tag</Trans>}
            description={<Trans>Wear a tag from one of your servers next to your name.</Trans>}
            chevron
            onClick={() => {
              openDecorationsOn("tag");
              navigate("decorations");
            }}
          />
          <SettingsRow
            icon="auto_awesome"
            title={<Trans>Browse all decorations</Trans>}
            description={<Trans>See everything with a live preview.</Trans>}
            chevron
            onClick={() => navigate("decorations")}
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
