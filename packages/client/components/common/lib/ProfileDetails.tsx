import "./profileTheme.css";
import { useLingui } from "@lingui-solid/solid/macro";
import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { useQuery } from "@tanstack/solid-query";
import { For, Show } from "solid-js";
import type { User } from "stoat.js";
import {
  type ProfileGradient,
  privateProfileFor,
  profileDetails,
} from "./gangio";

export function useProfileDetails(user: () => User) {
  const state = useState();
  const client = useClient();
  const query = useQuery(() => ({
    queryKey: [
      "profile-details",
      client().user?.id,
      user().id,
      user().relationship,
      user().flags,
    ],
    enabled:
      !!state.auth.getSession()?.token &&
      !privateProfileFor(user()) &&
      !user().bot,
    queryFn: () => profileDetails(state.auth.getSession()?.token, user().id),
    staleTime: 30000,
    retry: false,
  }));
  return () => (privateProfileFor(user()) ? undefined : query.data);
}

export function profileTheme(pair?: ProfileGradient | null) {
  if (!pair) return {};
  return {
    "--md-sys-color-primary": "color-mix(in srgb, " + pair[0] + " 58%, white)",
    "--md-sys-color-on-primary": "#161320",
    "--profile-edge": "linear-gradient(180deg," + pair[0] + "," + pair[1] + ")",
    "--profile-tint": "color-mix(in srgb," + pair[0] + " 50%," + pair[1] + ")",
  };
}

export function paintGradient(pair?: ProfileGradient | null, strength = 42) {
  if (!pair) return undefined;
  const color = (c: string) =>
    "color-mix(in srgb, " +
    c +
    " " + strength + "%, var(--md-sys-color-surface-container-low))";
  return (
    "linear-gradient(155deg," + color(pair[0]) + "," + color(pair[1]) + ")"
  );
}

export const giftLevels = [1, 2, 3, 6, 10, 20];
export const giftNames = [
  "Spark",
  "Joy",
  "Star",
  "Radiance",
  "Aurora",
  "Supernova",
];
export const giftIcon = (i: number) =>
  "/profile-art/gifting-" + (i + 1) + ".svg";
export function GiftProgress(props: { count: number; compact?: boolean }) {
  const { t } = useLingui();
  const next = () => giftLevels.find((n) => n > props.count);
  return (
    <section
      style={{
        padding: "16px",
        "border-radius": "16px",
        background: "var(--md-sys-color-surface-container-high)",
      }}
    >
      <strong>
        {t`Gifting`} · {props.count}
        {next() ? " / " + next() : " ✓"}
      </strong>
      <progress
        style={{ width: "100%", "accent-color": "#a48aff" }}
        value={Math.min(20, props.count)}
        max={next() ?? 20}
      />
      <Show when={!props.compact}>
        <p>{t`Each Gang Shop or Genesis gift counts once when the recipient claims it.`}</p>
      </Show>
      <div
        style={{
          display: "grid",
          "grid-template-columns": "repeat(3,minmax(0,1fr))",
          gap: "10px",
        }}
      >
        <For each={giftLevels}>
          {(n, i) => (
            <div
              style={{
                display: "grid",
                "justify-items": "center",
                opacity: props.count >= n ? 1 : 0.52,
                "font-size": "12px",
              }}
            >
              <img src={giftIcon(i())} width="52" height="52" alt="" />
              <b>{giftNames[i()]}</b>
              <span>
                {props.count >= n ? "✓ " : ""}
                {n}
              </span>
            </div>
          )}
        </For>
      </div>
    </section>
  );
}
