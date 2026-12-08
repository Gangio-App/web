import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { useClient } from "@revolt/client";
import {
  BOOST_EMOJI,
  BoostStatus,
  boostServer,
  boostStatus,
  setVanityInvite,
} from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { ServerSettingsProps } from "../ServerSettings";

/**
 * Server boost: status, perks and the custom invite link
 */
export function ServerBoost(props: ServerSettingsProps) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const token = () => state.auth.getSession()?.token;

  const [status, { mutate }] = createResource(() =>
    boostStatus(token(), props.server.id).catch(() => null),
  );
  const [confirm, setConfirm] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [code, setCode] = createSignal<string>();
  const [saved, setSaved] = createSignal(false);

  async function act(fn: () => Promise<BoostStatus>) {
    setBusy(true);
    setError();
    setSaved(false);
    try {
      const next = await fn();
      mutate((s) => ({ ...s!, ...next }));
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

  const base = `${window.location.host}/invite/`;
  const price = () => (status()?.price ?? 15000).toLocaleString();
  const untilText = (s: BoostStatus) => {
    const date = new Date(s.expires!).toLocaleDateString(undefined, { day: "numeric", month: "long" });
    return t`Boosted until ${date}`;
  };
  const levelText = (s: BoostStatus) => {
    const n = s.level;
    return n === 1 ? t`1 boost` : t`${n} boosts`;
  };
  const daysText = () => {
    const days = status()?.days ?? 30;
    return t`Each boost adds ${days} days for everyone in the server.`;
  };
  const emojiText = () => {
    const from = BOOST_EMOJI.base;
    const to = BOOST_EMOJI.boosted;
    return t`${to} emoji slots instead of ${from}`;
  };

  return (
    <Show when={status()} fallback={<Muted><Trans>Loading…</Trans></Muted>}>
      {(s) => (
        <Wrap>
          <Hero data-active={s().level ? "" : undefined}>
            <div class="glow" />
            <div class="top">
              <Symbol size={30}>rocket_launch</Symbol>
              <div>
                <h2>
                  <Show when={s().level} fallback={<Trans>Boost this server</Trans>}>
                    {levelText(s())}
                  </Show>
                </h2>
                <p>
                  <Show when={s().level} fallback={daysText()}>
                    {untilText(s())}
                  </Show>
                </p>
              </div>
            </div>

            <Show when={s().boosters.length}>
              <Boosters>
                <For each={s().boosters.slice(0, 8)}>
                  {(id) => {
                    const u = () => client().users.get(id);
                    return (
                      <span title={u()?.displayName ?? ""}>
                        <Avatar size={28} src={u()?.animatedAvatarURL} fallback={u()?.displayName} />
                      </span>
                    );
                  }}
                </For>
                <span class="label"><Trans>boosted by</Trans></span>
              </Boosters>
            </Show>

            <BoostButton
              data-confirm={confirm() ? "" : undefined}
              disabled={busy()}
              onClick={() =>
                confirm()
                  ? act(() => boostServer(token(), props.server.id))
                  : setConfirm(true)
              }
            >
              <Show
                when={confirm()}
                fallback={
                  <>
                    <GangCoin size={18} /> <Trans>Boost</Trans> · {price()}
                  </>
                }
              >
                <Trans>Tap again to spend</Trans> {price()}
              </Show>
            </BoostButton>
          </Hero>

          <Show when={error()}>
            <ErrorText>{error()}</ErrorText>
          </Show>

          <Perks>
            <Perk data-on={s().level ? "" : undefined}>
              <Symbol>link</Symbol>
              <div>
                <strong><Trans>Custom invite link</Trans></strong>
                <span>{base}<b>yourname</b></span>
              </div>
            </Perk>
            <Perk data-on={s().level ? "" : undefined}>
              <Symbol>add_reaction</Symbol>
              <div>
                <strong><Trans>More emoji slots</Trans></strong>
                <span>{emojiText()}</span>
              </div>
            </Perk>
            <Perk data-on={s().level ? "" : undefined}>
              <Symbol>gif_box</Symbol>
              <div>
                <strong><Trans>Animated server icon</Trans></strong>
                <span><Trans>Upload a GIF as the server icon</Trans></span>
              </div>
            </Perk>
          </Perks>

          <Show when={s().level && s().can_manage}>
            <Section>
              <h3><Trans>Custom invite link</Trans></h3>
              <VanityRow>
                <span class="prefix">{base}</span>
                <input
                  value={code() ?? s().vanity ?? ""}
                  placeholder="yourname"
                  maxLength={24}
                  onInput={(e) => setCode(e.currentTarget.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                />
                <SaveButton
                  disabled={busy() || code() === undefined || code() === (s().vanity ?? "")}
                  onClick={async () => {
                    if (await act(() => setVanityInvite(token(), props.server.id, code() ?? ""))) {
                      setCode();
                      setSaved(true);
                    }
                  }}
                >
                  <Trans>Save</Trans>
                </SaveButton>
              </VanityRow>
              <Show when={saved() && s().vanity}>
                <Muted>
                  <Trans>Live at</Trans> {base}{s().vanity}
                </Muted>
              </Show>
            </Section>
          </Show>
        </Wrap>
      )}
    </Show>
  );
}

const Wrap = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px", color: "var(--md-sys-color-on-surface)" },
});

const Hero = styled("div", {
  base: {
    position: "relative",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    gap: "18px",
    padding: "24px",
    borderRadius: "24px",
    color: "#fff",
    background: "linear-gradient(135deg, #2a1f5c 0%, #1b1535 100%)",
    "& .glow": {
      position: "absolute",
      inset: "-40% -20% auto auto",
      width: "320px",
      height: "320px",
      borderRadius: "50%",
      background: "radial-gradient(circle, rgba(236, 72, 153, 0.45), transparent 65%)",
      pointerEvents: "none",
    },
    "&[data-active] .glow": {
      background: "radial-gradient(circle, rgba(167, 139, 250, 0.7), transparent 65%)",
    },
    "& .top": { position: "relative", display: "flex", alignItems: "center", gap: "14px" },
    "& h2": { fontSize: "22px", fontWeight: 800, letterSpacing: "-0.02em" },
    "& p": { fontSize: "14px", opacity: 0.8, marginTop: "2px" },
  },
});

const Boosters = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    "& > span:not(.label)": { marginRight: "-8px", borderRadius: "50%", boxShadow: "0 0 0 3px #231a48" },
    "& .label": { marginLeft: "16px", fontSize: "13px", opacity: 0.75 },
  },
});

const BoostButton = styled("button", {
  base: {
    position: "relative",
    alignSelf: "flex-start",
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    padding: "11px 22px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontWeight: 800,
    fontSize: "15px",
    color: "#fff",
    background: "linear-gradient(90deg, #7c5cff, #ec4899)",
    boxShadow: "0 8px 24px -8px rgba(236, 72, 153, 0.8)",
    transition: "transform 0.15s, filter 0.15s",
    _hover: { transform: "translateY(-1px)", filter: "brightness(1.08)" },
    _disabled: { opacity: 0.6, cursor: "default" },
    "&[data-confirm]": { background: "#fff", color: "#1b1535" },
  },
});

const Perks = styled("div", {
  base: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: "10px" },
});

const Perk = styled("div", {
  base: {
    display: "flex",
    gap: "12px",
    padding: "16px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    "& > span:first-child": { color: "var(--md-sys-color-outline)" },
    "& strong": { display: "block", fontWeight: 700, marginBottom: "2px" },
    "& div > span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)", wordBreak: "break-all" },
    "&[data-on] > span:first-child": { color: "#a78bfa" },
  },
});

const Section = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    "& h3": { fontSize: "12px", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--md-sys-color-outline)" },
  },
});

const VanityRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "6px 6px 6px 16px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-high)",
    "& .prefix": { fontSize: "14px", color: "var(--md-sys-color-outline)", whiteSpace: "nowrap" },
    "& input": {
      flex: 1,
      minWidth: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      color: "inherit",
      fontSize: "15px",
      fontWeight: 700,
    },
  },
});

const SaveButton = styled("button", {
  base: {
    padding: "9px 18px",
    borderRadius: "12px",
    border: "none",
    cursor: "pointer",
    fontWeight: 800,
    color: "#fff",
    background: "#7c5cff",
    _disabled: { opacity: 0.45, cursor: "default" },
  },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});

const Muted = styled("div", {
  base: { fontSize: "13px", color: "var(--md-sys-color-outline)" },
});
