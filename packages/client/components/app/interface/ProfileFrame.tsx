import { Show } from "solid-js";

import { styled } from "styled-system/jsx";

import { type ProfileFrame, profileFrameFor } from "@revolt/common/lib/gangio";

/**
 * A profile frame drawn over a card: the iron edge all round, an ornament in
 * each corner and the crest on the top edge. Put it inside a positioned box
 * that doesn't clip; it sits on the box's edges and reaches past them.
 */
export function ProfileFrameOverlay(props: {
  userId?: string;
  /** a frame to show instead of the user's own (shop previews) */
  frame?: ProfileFrame;
  /** size of the pieces, 1 = profile card size */
  scale?: number;
  /** draw inside the box, as a CSS inset (for boxes that clip) */
  inset?: string;
  /** leave the crest off (no room above the box) */
  noCrest?: boolean;
}) {
  const frame = () => props.frame ?? profileFrameFor(props.userId);
  return (
    <Show when={frame()} keyed>
      {(f) => (
        <Overlay
          aria-hidden="true"
          style={{
            "--pf": String(props.scale ?? 1),
            "--pfc": f.color ?? "#4b4358",
            ...(props.inset ? { inset: props.inset, "border-radius": "16px" } : {}),
          }}
        >
          <Show
            when={/\/riftblade\/?$/.test(f.url)}
            fallback={<>
              <span class="edge" />
              <img class="c tl" src={`${f.url}/corner.webp`} alt="" />
              <img class="c tr" src={`${f.url}/corner.webp`} alt="" />
              <img class="c bl" src={`${f.url}/corner.webp`} alt="" />
              <img class="c br" src={`${f.url}/corner.webp`} alt="" />
            </>}
          >
            {/* Keep the corners fixed and repeat whole edge sections between them. */}
            <span style={{
              position: "absolute",
              inset: "calc(-28px * var(--pf))",
              border: "calc(52px * var(--pf)) solid transparent",
              "border-image": `url("${f.url}/edge.webp") 104 / 1 / 0 round`,
            }} />
          </Show>
          <Show when={!props.noCrest}>
            <img class="crest" src={`${f.url}/crest.webp`} alt="" />
          </Show>
        </Overlay>
      )}
    </Show>
  );
}

const Overlay = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    zIndex: 5,
    borderRadius: "inherit",
    pointerEvents: "none",
    "& .edge": {
      position: "absolute",
      inset: 0,
      borderRadius: "inherit",
      boxShadow:
        "inset 0 0 0 calc(3px * var(--pf)) var(--pfc), inset 0 0 0 calc(4px * var(--pf)) rgba(0, 0, 0, 0.55), 0 0 0 calc(1px * var(--pf)) rgba(0, 0, 0, 0.6)",
    },
    // the corner art has the card's corner 20% in from its top-left
    "& .c": {
      position: "absolute",
      width: "calc(100px * var(--pf))",
      height: "calc(100px * var(--pf))",
    },
    "& .tl": { left: "calc(-20px * var(--pf))", top: "calc(-20px * var(--pf))" },
    "& .tr": { right: "calc(-20px * var(--pf))", top: "calc(-20px * var(--pf))", transform: "scaleX(-1)" },
    "& .bl": { left: "calc(-20px * var(--pf))", bottom: "calc(-20px * var(--pf))", transform: "scaleY(-1)" },
    "& .br": { right: "calc(-20px * var(--pf))", bottom: "calc(-20px * var(--pf))", transform: "scale(-1, -1)" },
    // the crest stands on the top edge (its base line is 81% down the art)
    "& .crest": {
      position: "absolute",
      left: "50%",
      top: "calc(-73px * var(--pf))",
      width: "calc(200px * var(--pf))",
      height: "calc(90px * var(--pf))",
      transform: "translateX(-50%)",
    },
  },
});
