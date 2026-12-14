import { Trans } from "@lingui-solid/solid/macro";

import { iconSize } from "@revolt/ui";

import MdArrowForward from "@material-design-icons/svg/filled/arrow_forward.svg?component-solid";


import { FloatingIndicator } from "./FloatingIndicator";

interface Props {
  /**
   * Jump back to present messages
   */
  onClick: () => void;
}

/**
 * Component indicating user can jump back to present messages
 */
export function JumpToBottom(props: Props) {
  return (
    <FloatingIndicator position="bottom" onClick={props.onClick}>
      <span class="dot" />
      <span style={{ "flex-grow": 1 }}>
        <Trans>Viewing older messages</Trans>
      </span>
      <span class="action">
        <Trans>Jump to present</Trans>
        <MdArrowForward {...iconSize(14)} />
      </span>
    </FloatingIndicator>
  );
}
