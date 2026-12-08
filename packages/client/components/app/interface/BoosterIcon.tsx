import { Show } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { css } from "styled-system/css";

import { boosterFilter, boosterFor } from "@revolt/common/lib/gangio";
import { useTime } from "@revolt/i18n";

/**
 * Small booster gem shown next to a name, tinted by how long they've boosted
 */
export function BoosterIcon(props: { userId?: string; size?: number }) {
  const { t } = useLingui();
  const dayjs = useTime();
  const booster = () => boosterFor(props.userId);

  const tooltip = () => {
    const since = dayjs(booster()!.since).format("MMM D, YYYY");
    return t`Server booster since ${since}`;
  };

  return (
    <Show when={booster()}>
      <img
        class={gem}
        src="/assets/web/boosted.webp"
        alt=""
        draggable={false}
        use:floating={{ tooltip: { placement: "top", content: tooltip() } }}
        style={{
          width: `${props.size ?? 16}px`,
          height: `${props.size ?? 16}px`,
          filter: boosterFilter(booster()!.months),
        }}
      />
    </Show>
  );
}

const gem = css({
  flexShrink: 0,
  objectFit: "contain",
  verticalAlign: "middle",
  userSelect: "none",
});
