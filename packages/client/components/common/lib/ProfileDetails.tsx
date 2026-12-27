import { useLingui } from "@lingui-solid/solid/macro";
import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { useQuery, useQueryClient } from "@tanstack/solid-query";
import { For, Show, createSignal } from "solid-js";
import type { User } from "stoat.js";
import {
  type ProfileDetails,
  type ProfileGradient,
  privateProfileFor,
  profileDetails,
  saveGradient,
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

export function paintGradient(pair?: ProfileGradient | null) {
  if (!pair) return undefined;
  const color = (c: string) =>
    "color-mix(in srgb, " +
    c +
    " 42%, var(--md-sys-color-surface-container-low))";
  return (
    "linear-gradient(155deg," + color(pair[0]) + "," + color(pair[1]) + ")"
  );
}

const looks: ProfileGradient[] = [
  ["#834aff", "#ed62ce"],
  ["#266aff", "#38d5bf"],
  ["#f1456c", "#59124c"],
  ["#ffa849", "#f65a85"],
  ["#323452", "#030211"],
];
export function GradientEditor(props: { user: User }) {
  const { t } = useLingui();
  const state = useState();
  const cache = useQueryClient();
  const details = useProfileDetails(() => props.user);
  const [draft, setDraft] = createSignal<ProfileGradient | null | undefined>();
  const current = () => (draft() === undefined ? details()?.gradient : draft());
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal(false);
  async function save() {
    const pair = current() ?? null;
    setSaving(true);
    setError(false);
    try {
      await saveGradient(state.auth.getSession()?.token, pair);
      cache.setQueriesData<ProfileDetails>(
        { queryKey: ["profile-details", props.user.id, props.user.id] },
        (old) => ({ ...old, gradient: pair }),
      );
      setDraft(undefined);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <section>
      <div
        aria-hidden="true"
        style={{
          height: "36px",
          background: paintGradient(current()) ?? "var(--md-sys-color-surface-container-low)",
          "border-radius": "10px",
        }}
      />
      <fieldset
        disabled={saving()}
        style={{
          border: 0,
          padding: "12px 0 0",
          margin: 0,
          display: "flex",
          gap: "10px",
          "align-items": "center",
          "flex-wrap": "wrap",
        }}
      >
        <For each={looks}>
          {(pair) => (
            <button
              type="button"
              aria-label={pair.join(" → ")}
              aria-pressed={pair.join() === current()?.join()}
              style={{
                background: "linear-gradient(145deg," + pair.join() + ")",
                width: "34px",
                height: "34px",
                "border-radius": "50%",
                cursor: "pointer",
                border: "2px solid transparent",
                outline:
                  pair.join() === current()?.join()
                    ? "2px solid currentColor"
                    : "none",
              }}
              onClick={() => setDraft(pair)}
            />
          )}
        </For>
        <For each={[0, 1]}>
          {(i) => (
            <input
              type="color"
              aria-label={i ? t`End color` : t`Start color`}
              value={(current() ?? looks[0])[i]}
              style={{
                width: "34px",
                height: "34px",
                background: "transparent",
                border: 0,
                cursor: "pointer",
              }}
              onInput={(e) => {
                const pair: ProfileGradient = [...(current() ?? looks[0])];
                pair[i] = e.currentTarget.value;
                setDraft(pair);
              }}
            />
          )}
        </For>
        <button
          type="button"
          style={{
            cursor: "pointer",
            color: "inherit",
            background: "transparent",
            border: 0,
          }}
          onClick={() => setDraft(null)}
        >{t`Reset`}</button>
        <button
          type="button"
          disabled={draft() === undefined}
          onClick={save}
          style={{
            opacity: draft() === undefined ? 0.5 : 1,
            cursor: "pointer",
            padding: "9px 18px",
            "border-radius": "12px",
            border: 0,
            background: "var(--md-sys-color-primary)",
            color: "var(--md-sys-color-on-primary)",
          }}
        >{t`Save`}</button>
      </fieldset>
      <Show when={error()}>
        <span role="alert">{t`Couldn't save your profile gradient.`}</span>
      </Show>
    </section>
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
