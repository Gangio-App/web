import { useLingui } from "@lingui-solid/solid/macro";
import { DialogProps } from "@revolt/ui";
import { MutualList } from "./MutualList";

import { useModals } from "..";
import { Modals } from "../types";

export function UserProfileMutualFriendsModal(
  props: DialogProps & Modals & { type: "user_profile_mutual_friends" },
) {
  const { openModal } = useModals();

  const { t } = useLingui();
  return (
    <MutualList show={props.show} onClose={props.onClose}
      friends title={t`Mutual Friends`} items={props.users}
      row={user => ({
        name: user.displayName || user.username, handle: user.username, image: user.animatedAvatarURL,
        open: () => openModal({ type: "user_profile", user }),
      })}
    />
  );
}
