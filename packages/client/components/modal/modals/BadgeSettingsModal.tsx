import { createMemo, onMount } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { useClient } from "@revolt/client";
import { useTime } from "@revolt/i18n";
import { useState } from "@revolt/state";
import { useProfileDetails } from "@revolt/common/lib/ProfileDetails";
import { reportStream } from "@revolt/common/lib/streamTime";
import { useGenesisTier, useGenesisTierName } from "@revolt/app/interface/GenesisIcon";
import { applyBadgePrefs, badgePrefsFor, buildBadgeItems, loadBadgePrefs, useBadgeCatalog } from "@revolt/ui/components/features/profiles/ProfileBadges";
import type { DialogProps } from "@revolt/ui";
import type { Modals } from "../types";
import { BadgesModal } from "./Badges";

export function BadgeSettingsModal(props: DialogProps & Modals & { type: "badge_settings" }) {
  const client = useClient();
  const state = useState();
  const { i18n } = useLingui();
  const me = () => client().user!;
  const details = useProfileDetails(me);
  const dayjs = useTime();
  const catalog = useBadgeCatalog();
  const tier = useGenesisTier();
  const tierName = useGenesisTierName();
  onMount(() => {
    loadBadgePrefs(me().id);
    void reportStream(me().id, state.auth.getSession()?.token, 0);
  });
  const items = createMemo(() => applyBadgePrefs(buildBadgeItems(me(), {
    gifts:details()?.gifts, dayjs, dynamicBadges:catalog(), genesisTier:tier(me().id),
    tierName, locale:i18n().locale,
  }), {hidden:[], order:badgePrefsFor(me().id)?.order ?? []}));

  return <BadgesModal show={props.show} onClose={props.onClose} type="badges" editable
    owner={me().displayName ?? me().username} items={items()} selected={props.selected ?? ""} />;
}
