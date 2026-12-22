import { For, JSX, createMemo } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import type { ShopItem } from "@revolt/common/lib/gangio";
import { GangCoin } from "@revolt/app/interface/GangCoin";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Band } from "./ShopNameplates";

/** The three helmets shown at the top of the collection */
const COVER = ["oni-frame", "racer-frame", "juggernaut-frame"];

/**
 * The helmets as a featured collection on the shop home: three of them worn by
 * your own avatar, then every helmet to buy
 */
export function HelmetBand(props: {
  items: ShopItem[];
  owned: string[];
  onSeeAll: () => void;
  children: (item: ShopItem, index: number) => JSX.Element;
}) {
  const client = useClient();
  const cover = createMemo(() => {
    const chosen = props.items.filter((i) => COVER.includes(i.id));
    return [...chosen, ...props.items.filter((i) => !COVER.includes(i.id))].slice(0, 3);
  });
  const count = () => props.items.length;
  const have = () => props.items.filter((i) => props.owned.includes(i.id)).length;
  const lowest = () => Math.min(...props.items.map((i) => i.price)).toLocaleString();

  return (
    <Band>
      <div class="head">
        <div class="lead">
          <span class="eyebrow">
            <Symbol size={15} fill>
              shield
            </Symbol>
            <Trans>New collection</Trans>
          </span>
          <h2>
            <Trans>Helmets</Trans>
          </h2>
          <p>
            <Trans>They cover your avatar, then open up to show it. {count()} helmets to collect.</Trans>
          </p>
          <div class="meta">
            <span class="price">
              <GangCoin size={18} />
              <Trans>From {lowest()}</Trans>
            </span>
            <span class="price">
              <Trans>
                {have()} of {count()} owned
              </Trans>
            </span>
            <button onClick={props.onSeeAll}>
              <Trans>See all {count()}</Trans>
              <Symbol size={18}>chevron_right</Symbol>
            </button>
          </div>
        </div>

        <Trio aria-hidden="true">
          <For each={cover()}>
            {(item) => (
              <Avatar
                size={96}
                src={client().user?.animatedAvatarURL}
                fallback={client().user?.displayName}
                frame={item.image ?? undefined}
              />
            )}
          </For>
        </Trio>
      </div>

      {/* four to a row at most, so eight helmets fill two rows */}
      <div class="row" style={{ "grid-template-columns": "repeat(auto-fill, minmax(max(200px, 22%), 1fr))" }}>
        <For each={props.items}>{(item, i) => props.children(item, i())}</For>
      </div>
    </Band>
  );
}

const Trio = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "34px",
    padding: "16px 24px",
    flexShrink: 0,
    "@media (max-width: 760px)": { display: "none" },
  },
});
