import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  NameStyle,
  ShopItem,
  ShopProfile,
  fetchShop,
  refreshNames,
  setLocalNameStyle,
  shopEquip,
  shopNameColor,
  tagOptions,
  wearTag,
} from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { StyledName } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Pick the name effect, font and colour you own from the Gang Shop
 */
export function NameStyleSettings() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const modals = useModals();
  const token = () => state.auth.getSession()?.token;

  const [shop, { mutate }] = createResource(() => fetchShop(token()));
  const [tags, { mutate: mutateTags }] = createResource(() => tagOptions(token()).catch(() => null));
  const wornTag = () => tags()?.options.find((o) => o.server === tags()?.current);

  async function wear(server: string | null) {
    setBusy("tag");
    setError();
    try {
      await wearTag(token(), server);
      mutateTags((v) => (v ? { ...v, current: server } : v));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy();
    }
  }
  const [busy, setBusy] = createSignal<string>();
  const [error, setError] = createSignal<string>();
  const [draft, setDraft] = createSignal<string>();
  let colorTimer: ReturnType<typeof setTimeout> | undefined;

  const name = () => client().user?.displayName ?? client().user?.username ?? "gangio";
  const owned = (p: ShopProfile, type: ShopItem["type"]) =>
    p.items.filter((i) => i.type === type && p.owned.includes(i.id));
  const styleOf = (p: ShopProfile, patch: NameStyle = {}): NameStyle => {
    const s = (id: string | null) => (p.items.find((i) => i.id === id)?.style ?? null) as never;
    return {
      effect: s(p.name_style.effect),
      font: s(p.name_style.font),
      color: draft() ?? p.name_style.color,
      ...patch,
    };
  };

  async function apply(key: string, fn: () => Promise<ShopProfile>) {
    setBusy(key);
    setError();
    try {
      const next = await fn();
      mutate(next);
      setLocalNameStyle(client().user!.id, styleOf(next));
      refreshNames();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy();
    }
  }

  function openShop() {
    modals.closeAll();
    navigate("/shop");
  }

  return (
    <Show when={shop()}>
      {(p) => (
        <Wrap>
          <Preview>
            <span class="name">
              <StyledName style={styleOf(p())}>{name()}</StyledName>
              <Show when={wornTag()}>
                {(w) => (
                  <TagChip>
                    <Show when={w().icon} fallback={<i />}>
                      <img src={`/autumn/icons/${w().icon}`} alt="" />
                    </Show>
                    {w().tag}
                  </TagChip>
                )}
              </Show>
            </span>
            <button class="shop" onClick={openShop}>
              <Symbol size={16}>storefront</Symbol>
              <Trans>Get more styles</Trans>
            </button>
          </Preview>

          <Row>
            <span class="label"><Trans>Effect</Trans></span>
            <Chips>
              <Chip
                data-active={!p().name_style.effect ? "" : undefined}
                disabled={!!busy()}
                onClick={() => apply("effect", () => shopEquip(token(), null, "name_effect"))}
              >
                <Trans>None</Trans>
              </Chip>
              <For each={owned(p(), "name_effect")}>
                {(item) => (
                  <Chip
                    data-active={p().name_style.effect === item.id ? "" : undefined}
                    disabled={!!busy()}
                    onClick={() => apply(item.id, () => shopEquip(token(), item.id))}
                  >
                    <StyledName style={{ effect: item.style as never, color: p().name_style.color }}>{item.name}</StyledName>
                  </Chip>
                )}
              </For>
            </Chips>
          </Row>

          <Row>
            <span class="label"><Trans>Font</Trans></span>
            <Chips>
              <Chip
                data-active={!p().name_style.font ? "" : undefined}
                disabled={!!busy()}
                onClick={() => apply("font", () => shopEquip(token(), null, "name_font"))}
              >
                <Trans>Default</Trans>
              </Chip>
              <For each={owned(p(), "name_font")}>
                {(item) => (
                  <Chip
                    data-active={p().name_style.font === item.id ? "" : undefined}
                    disabled={!!busy()}
                    onClick={() => apply(item.id, () => shopEquip(token(), item.id))}
                  >
                    <StyledName style={{ font: item.style as never }}>{item.name}</StyledName>
                  </Chip>
                )}
              </For>
            </Chips>
          </Row>

          <Row>
            <span class="label"><Trans>Colour</Trans></span>
            <Show
              when={p().owned.includes("name-color")}
              fallback={
                <Locked onClick={openShop}>
                  <Symbol size={16}>lock</Symbol>
                  <Trans>Unlock Custom Colour in the Gang Shop</Trans>
                </Locked>
              }
            >
              <Chips>
                <Swatch>
                  <span style={{ background: draft() ?? p().name_style.color ?? "#ff2d55" }} />
                  <input
                    type="color"
                    value={draft() ?? p().name_style.color ?? "#ff2d55"}
                    aria-label={t`Name colour`}
                    onInput={(e) => {
                      const value = e.currentTarget.value;
                      setDraft(value);
                      setLocalNameStyle(client().user!.id, styleOf(p(), { color: value }));
                      clearTimeout(colorTimer);
                      colorTimer = setTimeout(
                        () => apply("color", () => shopNameColor(token(), value)).then(() => setDraft()),
                        600,
                      );
                    }}
                  />
                </Swatch>
                <Show when={p().name_style.color}>
                  <Chip disabled={!!busy()} onClick={() => apply("color", () => shopNameColor(token(), null))}>
                    <Trans>Reset</Trans>
                  </Chip>
                </Show>
              </Chips>
            </Show>
          </Row>

          <Row>
            <span class="label"><Trans>Server tag</Trans></span>
            <Show
              when={tags()?.options.length}
              fallback={
                <Muted>
                  <Trans>Servers boosted to Level 2 can set a tag. Join one to wear its tag next to your name.</Trans>
                </Muted>
              }
            >
              <Chips>
                <Chip
                  data-active={!tags()?.current ? "" : undefined}
                  disabled={!!busy()}
                  onClick={() => wear(null)}
                >
                  <Trans>None</Trans>
                </Chip>
                <For each={tags()!.options}>
                  {(o) => (
                    <Chip
                      data-active={tags()?.current === o.server ? "" : undefined}
                      disabled={!!busy()}
                      onClick={() => wear(o.server)}
                      title={o.name}
                    >
                      <TagChip style={{ "margin-left": 0 }}>
                        <Show when={o.icon} fallback={<i />}>
                          <img src={`/autumn/icons/${o.icon}`} alt="" />
                        </Show>
                        {o.tag}
                      </TagChip>
                      <span class="srv">{o.name}</span>
                    </Chip>
                  )}
                </For>
              </Chips>
            </Show>
          </Row>

          <Show when={error()}>
            <ErrorText>{error()}</ErrorText>
          </Show>
        </Wrap>
      )}
    </Show>
  );
}

const Wrap = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "14px", animation: "gangioFadeUp 0.3s ease-out both" },
});

const Preview = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    flexWrap: "wrap",
    padding: "16px 18px",
    borderRadius: "16px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.04)",
    "& .name": { fontSize: "22px", lineHeight: 1.4 },
    "& .shop": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "32px",
      padding: "0 12px",
      borderRadius: "10px",
      border: "none",
      cursor: "pointer",
      fontSize: "12px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.15s, transform 0.12s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
      _active: { transform: "scale(0.96)" },
    },
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& .label": { fontSize: "12px", fontWeight: 700, color: "var(--md-sys-color-outline)" },
  },
});

const Chips = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" },
});

const Chip = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    height: "34px",
    padding: "0 14px",
    borderRadius: "10px",
    border: "none",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: 600,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px transparent",
    transition: "background 0.15s, box-shadow 0.15s, transform 0.12s",
    _hover: { background: "var(--md-sys-color-surface-container-high)" },
    _active: { transform: "scale(0.96)" },
    _disabled: { cursor: "default" },
    "& .srv": { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-outline)" },
    "&[data-active]": {
      background: "rgba(124, 92, 255, 0.14)",
      boxShadow: "inset 0 0 0 1.5px #7c5cff",
    },
  },
});

const Locked = styled("button", {
  base: {
    alignSelf: "flex-start",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "34px",
    padding: "0 14px",
    borderRadius: "10px",
    border: "none",
    cursor: "pointer",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--md-sys-color-outline)",
    background: "var(--md-sys-color-surface-container)",
    _hover: { color: "var(--md-sys-color-on-surface)" },
  },
});

const Swatch = styled("label", {
  base: {
    position: "relative",
    display: "inline-flex",
    width: "34px",
    height: "34px",
    borderRadius: "10px",
    cursor: "pointer",
    "& span": {
      width: "100%",
      height: "100%",
      borderRadius: "10px",
      boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.18)",
      transition: "transform 0.15s, background 0.2s",
    },
    _hover: { "& span": { transform: "scale(1.06)" } },
    "& input": { position: "absolute", inset: 0, opacity: 0, cursor: "pointer" },
  },
});

const TagChip = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    height: "18px",
    marginLeft: "8px",
    padding: "0 6px 0 3px",
    borderRadius: "6px",
    fontSize: "10.5px",
    fontWeight: 800,
    letterSpacing: "0.05em",
    lineHeight: 1,
    verticalAlign: "middle",
    color: "var(--md-sys-color-on-surface)",
    background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
    "& img, & i": { width: "13px", height: "13px", borderRadius: "4px", objectFit: "cover" },
    "& i": { background: "var(--md-sys-color-primary)" },
  },
});

const Muted = styled("div", {
  base: { fontSize: "13px", color: "var(--md-sys-color-outline)" },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});
