import { useLingui } from "@lingui-solid/solid/macro";
import { DialogProps } from "@revolt/ui";
import { MutualList } from "./MutualList";
import { useNavigate } from "@solidjs/router";

import { useModals } from "..";
import { Modals } from "../types";

export function UserProfileMutualGroupsModal(
  props: DialogProps & Modals & { type: "user_profile_mutual_groups" },
) {
  const navigate = useNavigate();
  const { closeAll } = useModals();

  const { t } = useLingui();
  return (
    <MutualList show={props.show} onClose={props.onClose}
      title={t`Mutual Groups`} items={props.groups}
      row={group => ({
        name: group.name || group.id, image: group.animatedIconURL,
        open: () => { navigate(group.path); closeAll(); },
      })}
    />
  );
}
