import { ThemeEditor, themePresets } from "./ThemeEditor";
import { useProfileDetails, profileTheme, paintGradient } from "@revolt/common/lib/ProfileDetails";
import type { ProfileGradient } from "@revolt/common/lib/gangio";
import { For, Match, Show, Switch, createMemo, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { useNavigate } from "@solidjs/router";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { Nameplate } from "@revolt/app/interface/Nameplate";
import { ProfileEffectOverlay } from "@revolt/app/interface/ProfileEffect";
import { ProfileFrameOverlay } from "@revolt/app/interface/ProfileFrame";
import { TagPill } from "@revolt/app/interface/ServerTag";
import { TypingVibeSettings } from "@revolt/app/interface/vibes/TypingVibeSettings";
import { useClient } from "@revolt/client";
import { createOwnProfileResource } from "@revolt/client/resources";
import {
  NameStyle,
  ShopItem,
  ShopProfile,
  effectPoster,
  fetchShop,
  profileEffectOf,
  profileFrameOf,
  refreshProfileEffects,
  setLocalProfileEffect,
  refreshProfileFrames,
  setLocalProfileFrame,
  refreshFrames,
  refreshNameplates,
  refreshNames,
  setLocalFrame,
  setLocalNameStyle,
  setLocalPlate,
  shopEquip,
  shopNameColor,
  tagOptions,
  wearTag,
} from "@revolt/common/lib/gangio";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { Avatar, Dialog, StyledName } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Dropdown } from "../../_layout/Dropdown";
import { EmptyNote, SearchBox } from "../../_layout/Fields";
import { RowButton, SettingsCard, SettingsRow } from "../../_layout/Rows";

type Tab = "themes" | "frames" | "plates" | "effects" | "names" | "tag" | "vibe";
type Filter = "all" | "owned" | "locked";
type Kind = "frame" | "name_effect" | "name_font" | "nameplate" | "profile_frame" | "profile_effect";

/**
 * Decorations: frames, name styles and typing vibes, with a live preview
 */
let nextTab: Tab | undefined;

/** Open Decorations on a given tab (call right before navigating to it) */
export function openDecorationsOn(tab: Tab) {
  nextTab = tab;
}

export function Decorations(props: { tab?: Tab }) {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const modals = useModals();
  const token = () => state.auth.getSession()?.token;

  const [tab, setTab] = createSignal<Tab>(props.tab ?? nextTab ?? "frames");
  nextTab = undefined;
  const [query, setQuery] = createSignal("");
  const [filter, setFilter] = createSignal<Filter>("all");
  const [trying, setTrying] = createSignal<ShopItem>();
  /** Pin the preview to what you're wearing now, even while hovering */
  const [pinWorn, setPinWorn] = createSignal(false);
  const profile = createOwnProfileResource();
  const [detail, setDetail] = createSignal<
    ShopItem | "none-frame" | "none-effect" | "none-font" | "none-plate" | "none-pframe" | "none-peffect"
  >();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();
  const [colour, setColour] = createSignal<string>();
  let colourTimer: ReturnType<typeof setTimeout> | undefined;

  const [shop, { mutate }] = createResource(() => fetchShop(token()));
  const [tags, { mutate: mutateTags }] = createResource(() => tagOptions(token()).catch(() => null));

  const user = () => client().user!;
  const details = useProfileDetails(user);
  const [themeDraft, setThemeDraft] = createSignal<ProfileGradient | null>();
  const tryingTheme = () => tab() === "themes" && themeDraft() !== undefined;
  const previewing = () => tab() === "themes" ? tryingTheme() : !!trying();
  const colors = () => !pinWorn() && tryingTheme() ? themeDraft() : details()?.gradient;
  const owns = (item: ShopItem) => !!shop()?.owned.includes(item.id);
  const itemsOf = (kind: Kind) => {
    const q = query().trim().toLowerCase();
    return (shop()?.items ?? [])
      .filter((i) => i.type === kind)
      .filter((i) => (filter() === "owned" ? owns(i) : filter() === "locked" ? !owns(i) : true))
      .filter((i) => !q || i.name.toLowerCase().includes(q))
      .sort((a, b) => Number(owns(b)) - Number(owns(a)) || a.price - b.price);
  };

  const worn = (kind: Kind) => {
    const p = shop();
    if (!p) return null;
    return (
      (kind === "frame"
        ? p.equipped
        : kind === "nameplate"
          ? p.equipped_nameplate
          : kind === "profile_frame"
            ? p.equipped_profile_frame
            : kind === "profile_effect"
              ? p.equipped_profile_effect
              : kind === "name_effect"
            ? p.name_style?.effect
            : p.name_style?.font) ?? null
    );
  };

  /** name style as worn, with an optional item tried on top */
  const nameStyle = (p: ShopProfile, extra?: ShopItem): NameStyle => {
    const s = (id: string | null) => (p.items.find((i) => i.id === id)?.style ?? null) as never;
    const base: NameStyle = {
      effect: s(p.name_style.effect),
      font: s(p.name_style.font),
      color: colour() ?? p.name_style.color,
    };
    if (extra?.type === "name_effect") base.effect = extra.style as never;
    if (extra?.type === "name_font") base.font = extra.style as never;
    return base;
  };

  const previewFrame = () => {
    const tried = pinWorn() ? undefined : trying();
    if (tried?.type === "frame") return tried.image ?? undefined;
    return shop()?.items.find((i) => i.id === shop()?.equipped)?.image ?? undefined;
  };
  const previewPlate = () => {
    const tried = pinWorn() ? undefined : trying();
    if (tried?.type === "nameplate") return tried.image ?? undefined;
    return shop()?.items.find((i) => i.id === shop()?.equipped_nameplate)?.image ?? undefined;
  };
  const previewProfileFrame = () => {
    const tried = pinWorn() ? undefined : trying();
    if (tried?.type === "profile_frame") return profileFrameOf(tried);
    return profileFrameOf(shop()?.items.find((i) => i.id === shop()?.equipped_profile_frame));
  };
  const previewProfileEffect = () => {
    const tried = pinWorn() ? undefined : trying();
    if (tried?.type === "profile_effect") return profileEffectOf(tried);
    return profileEffectOf(shop()?.items.find((i) => i.id === shop()?.equipped_profile_effect));
  };
  const previewName = () => (shop() ? nameStyle(shop()!, pinWorn() ? undefined : trying()) : {});
  const timeNow = () => new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

  async function wear(kind: Kind, item: ShopItem | null) {
    setBusy(true);
    setError();
    try {
      const next =
        item || kind === "frame"
          ? await shopEquip(token(), item?.id ?? null)
          : await shopEquip(token(), null, kind);
      mutate(next);
      if (kind === "nameplate") {
        setLocalPlate(user().id, item?.image ?? undefined);
        refreshNameplates();
      } else if (kind === "profile_effect") {
        setLocalProfileEffect(user().id, profileEffectOf(item));
        refreshProfileEffects();
      } else if (kind === "profile_frame") {
        setLocalProfileFrame(user().id, profileFrameOf(item));
        refreshProfileFrames();
      } else if (kind === "frame") {
        setLocalFrame(user().id, item?.image ?? undefined);
        refreshFrames();
      } else {
        setLocalNameStyle(user().id, nameStyle(next));
        refreshNames();
      }
      setDetail();
      setTrying();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function open(item: ShopItem) {
    setTrying(item);
    if (owns(item)) return setDetail(item);
    modals.openModal({
      type: "shop_item",
      item,
      profile: shop()!,
      onBought: (next) => {
        mutate(next);
        setDetail(item);
      },
    });
  }

  function openShop(tabName?: string) {
    modals.closeAll();
    navigate(tabName ? `/shop?tab=${tabName}` : "/shop");
  }

  function pickColour(value: string) {
    setColour(value);
    setLocalNameStyle(user().id, nameStyle(shop()!));
    clearTimeout(colourTimer);
    colourTimer = setTimeout(async () => {
      try {
        mutate(await shopNameColor(token(), value));
        refreshNames();
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setColour();
      }
    }, 600);
  }

  async function resetColour() {
    try {
      const next = await shopNameColor(token(), null);
      mutate(next);
      setLocalNameStyle(user().id, nameStyle(next));
      refreshNames();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function pickTag(server: string | null) {
    try {
      await wearTag(token(), server);
      mutateTags((v) => (v ? { ...v, current: server } : v));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const wornTag = () => tags()?.options.find((o) => o.server === tags()?.current);

  const detailItem = () => {
    const d = detail();
    return typeof d === "object" ? d : undefined;
  };
  const detailKind = (): Kind | undefined => {
    const d = detail();
    if (!d) return;
    if (typeof d === "object") return d.type as Kind;
    return d === "none-frame"
      ? "frame"
      : d === "none-plate"
        ? "nameplate"
        : d === "none-pframe"
          ? "profile_frame"
          : d === "none-peffect"
            ? "profile_effect"
            : d === "none-effect"
            ? "name_effect"
            : "name_font";
  };
  const detailWorn = () => {
    const kind = detailKind();
    return !!kind && worn(kind) === (detailItem()?.id ?? null);
  };

  const filters = createMemo(() => [
    { value: "all" as const, label: t`Everything` },
    { value: "owned" as const, label: t`Owned` },
    { value: "locked" as const, label: t`Not owned yet` },
  ]);

  const Tiles = (p: { kind: Kind; noneLabel: string }) => (
    <Show
      when={itemsOf(p.kind).length || !query()}
      fallback={<EmptyNote icon="search_off" title={<Trans>Nothing matches your search</Trans>} />}
    >
      <Grid data-wide={p.kind === "nameplate" ? "" : undefined}>
        <Show when={filter() !== "locked" && !query()}>
          <Tile
            type="button"
            data-on={worn(p.kind) === null ? "" : undefined}
            onClick={() => {
              setTrying();
              setDetail(
                p.kind === "frame"
                  ? "none-frame"
                  : p.kind === "nameplate"
                    ? "none-plate"
                    : p.kind === "profile_frame"
                      ? "none-pframe"
                      : p.kind === "profile_effect"
                        ? "none-peffect"
                        : p.kind === "name_effect"
                      ? "none-effect"
                      : "none-font",
              );
            }}
          >
            <span class="art">
              <Symbol size={36}>block</Symbol>
            </span>
            <span class="name">{p.noneLabel}</span>
            <Show when={worn(p.kind) === null}>
              <span class="badge on">
                <Symbol size={16}>check</Symbol>
              </span>
            </Show>
          </Tile>
        </Show>
        <For each={itemsOf(p.kind)}>
          {(item) => (
            <Tile
              type="button"
              data-on={worn(p.kind) === item.id ? "" : undefined}
              data-trying={trying()?.id === item.id ? "" : undefined}
              onMouseEnter={() => {
                setPinWorn(false);
                setTrying(item);
              }}
              onMouseLeave={() => !detail() && setTrying()}
              onClick={() => open(item)}
            >
              <span class="art">
                <Switch
                  fallback={
                    <span class="sample">
                      <StyledName style={shop() ? nameStyle(shop()!, item) : {}}>{user().displayName}</StyledName>
                    </span>
                  }
                >
                  <Match when={p.kind === "frame"}>
                    <Avatar size={64} src={user().animatedAvatarURL} fallback={user().displayName} frame={item.image ?? undefined} />
                  </Match>
                  <Match when={p.kind === "profile_frame"}>
                    <span class="pfmini">
                      <ProfileFrameOverlay frame={profileFrameOf(item)} inset="5px" scale={0.32} noCrest />
                    </span>
                  </Match>
                  <Match when={p.kind === "profile_effect"}>
                    <span class="fxmini">
                      <Show when={effectPoster(profileEffectOf(item))} fallback={<Symbol size={34}>auto_awesome</Symbol>}>
                        {(src) => <img src={src()} alt="" />}
                      </Show>
                    </span>
                  </Match>
                  <Match when={p.kind === "nameplate"}>
                    <span class="platerow">
                      <Nameplate src={item.image ?? undefined} hoverHost="button" />
                      <Avatar size={26} src={user().animatedAvatarURL} fallback={user().displayName} />
                      <span>{user().displayName}</span>
                    </span>
                  </Match>
                </Switch>
              </span>
              <span class="name">{item.name}</span>
              <Show
                when={owns(item)}
                fallback={
                  <span class="price">
                    <GangCoin size={13} /> {item.price.toLocaleString()}
                  </span>
                }
              >
                <span class="rarity" data-rarity={item.rarity}>
                  {item.rarity}
                </span>
              </Show>
              <Show when={worn(p.kind) === item.id}>
                <span class="badge on">
                  <Symbol size={16}>check</Symbol>
                </span>
              </Show>
              <Show when={!owns(item)}>
                <span class="badge lock">
                  <Symbol size={14} fill>
                    lock
                  </Symbol>
                </span>
              </Show>
            </Tile>
          )}
        </For>
      </Grid>
    </Show>
  );

  return (
    <div style={{ container: "decorations / inline-size" }}>
    <Layout>
      <div class="main">
        <p class="lead">
          <Symbol size={20} fill>
            auto_awesome
          </Symbol>
          <Trans>Make your profile yours. Hover anything to try it on.</Trans>
        </p>

        <Banner>
          <span class="coin">
            <GangCoin size={26} />
          </span>
          <div class="text">
            <strong>
              <Trans>More in the Gang Shop</Trans>
            </strong>
            <span>
              <Show when={shop()} fallback="…">
                <Trans>You have {shop()!.balance.toLocaleString()} Gang Coins to spend on frames, name styles and vibe packs.</Trans>
              </Show>
            </span>
          </div>
          <button type="button" onClick={() => openShop()}>
            <Trans>Open shop</Trans>
          </button>
        </Banner>

        <Tabs>
          <button type="button" data-on={tab() === "themes" ? "" : undefined}
            onClick={()=>{
              setTrying(undefined);
              setPinWorn(false);
              if (details() && !details()?.gradient && !details()?.theme?.colors && themeDraft() === undefined) setThemeDraft(themePresets[0]);
              setTab("themes");
            }}>
            <Symbol size={18}>palette</Symbol><Trans>Profile themes</Trans>
          </button>
          <button type="button" data-on={tab() === "frames" ? "" : undefined} onClick={() => setTab("frames")}>
            <Symbol size={18}>account_circle</Symbol>
            <Trans>Frames</Trans>
          </button>
          <button type="button" data-on={tab() === "plates" ? "" : undefined} onClick={() => setTab("plates")}>
            <Symbol size={18}>badge</Symbol>
            <Trans>Nameplates</Trans>
          </button>
          <button type="button" data-on={tab() === "effects" ? "" : undefined} onClick={() => setTab("effects")}>
            <Symbol size={18}>auto_awesome</Symbol>
            <Trans>Effects</Trans>
          </button>
          <button type="button" data-on={tab() === "names" ? "" : undefined} onClick={() => setTab("names")}>
            <Symbol size={18}>format_color_text</Symbol>
            <Trans>Name style</Trans>
          </button>
          <button type="button" data-on={tab() === "tag" ? "" : undefined} onClick={() => setTab("tag")}>
            <Symbol size={18}>sell</Symbol>
            <Trans>Server tag</Trans>
          </button>
          <button type="button" data-on={tab() === "vibe" ? "" : undefined} onClick={() => setTab("vibe")}>
            <Symbol size={18}>keyboard</Symbol>
            <Trans>Typing Vibe</Trans>
          </button>
        </Tabs>

        <Show when={tab() === "frames" || tab() === "plates" || tab() === "effects" || tab() === "names"}>
          <Tools>
            <SearchBox value={query()} onInput={(e) => setQuery(e.currentTarget.value)} placeholder={t`Search decorations`} />
            <Dropdown value={filter()} options={filters()} onChange={setFilter} width="190px" />
          </Tools>
        </Show>

        <Show when={error()}>
          <ErrorText>{error()}</ErrorText>
        </Show>

        <Show when={shop()} fallback={<EmptyNote icon="hourglass_top" title={<Trans>Loading your decorations…</Trans>} />}>
          <Switch>
            <Match when={tab() === "themes"}>
              <ThemeEditor userId={user().id} balance={shop()!.balance} details={details()}
                draft={themeDraft()} change={pair=>{setThemeDraft(pair); setPinWorn(false);}}
                onPaid={balance=>mutate(old=>old && {...old,balance})}
                buy={()=>{modals.closeAll();navigate("/gang-coins/buy");}} />
            </Match>
            <Match when={tab() === "frames"}>
              <Part>
                <h3>
                  <Trans>Frames</Trans>
                </h3>
                <p>
                  <Trans>A frame around your avatar, everywhere you show up.</Trans>
                </p>
                <Tiles kind="frame" noneLabel={t`None`} />
              </Part>
              <Part>
                <h3>
                  <Trans>Profile frames</Trans>
                </h3>
                <p>
                  <Trans>An ornate border around your profile card.</Trans>
                </p>
                <Tiles kind="profile_frame" noneLabel={t`None`} />
              </Part>
            </Match>
            <Match when={tab() === "effects"}>
              <Part>
                <h3>
                  <Trans>Profile effects</Trans>
                </h3>
                <p>
                  <Trans>An animation that plays over your profile card whenever someone opens it.</Trans>
                </p>
                <Tiles kind="profile_effect" noneLabel={t`No effect`} />
              </Part>
            </Match>
            <Match when={tab() === "plates"}>
              <Part>
                <h3>
                  <Trans>Nameplates</Trans>
                </h3>
                <p>
                  <Trans>An animated plate behind your name in the member list and on your user bar.</Trans>
                </p>
                <Tiles kind="nameplate" noneLabel={t`None`} />
              </Part>
            </Match>
            <Match when={tab() === "names"}>
              <Part>
                <h3>
                  <Trans>Effects</Trans>
                </h3>
                <p>
                  <Trans>Animation on your name in chat and the member list.</Trans>
                </p>
                <Tiles kind="name_effect" noneLabel={t`No effect`} />
              </Part>
              <Part>
                <h3>
                  <Trans>Fonts</Trans>
                </h3>
                <p>
                  <Trans>The typeface of your name.</Trans>
                </p>
                <Tiles kind="name_font" noneLabel={t`Default font`} />
              </Part>
              <Part>
                <h3>
                  <Trans>Colour</Trans>
                </h3>
                <SettingsCard>
                  <SettingsRow
                    icon="palette"
                    title={<Trans>Name colour</Trans>}
                    description={
                      shop()!.owned.includes("name-color") ? (
                        <Trans>Pick any colour for your name.</Trans>
                      ) : (
                        <Trans>Unlock custom colour in the Gang Shop.</Trans>
                      )
                    }
                    control={
                      <Show
                        when={shop()!.owned.includes("name-color")}
                        fallback={
                          <RowButton type="button" onClick={() => openShop("names")}>
                            <Symbol size={16}>lock</Symbol>
                            <Trans>Unlock</Trans>
                          </RowButton>
                        }
                      >
                        <Swatch style={{ background: colour() ?? shop()!.name_style.color ?? "#ff2d55" }}>
                          <input
                            type="color"
                            aria-label={t`Name colour`}
                            value={colour() ?? shop()!.name_style.color ?? "#ff2d55"}
                            onInput={(e) => pickColour(e.currentTarget.value)}
                          />
                        </Swatch>
                        <Show when={shop()!.name_style.color}>
                          <RowButton type="button" onClick={resetColour}>
                            <Trans>Reset</Trans>
                          </RowButton>
                        </Show>
                      </Show>
                    }
                  />
                </SettingsCard>
              </Part>
            </Match>
            <Match when={tab() === "tag"}>
              <Part>
                <h3>
                  <Trans>Server tag</Trans>
                </h3>
                <p>
                  <Trans>A small tag from one of your servers, shown next to your name everywhere.</Trans>
                </p>
                <SettingsCard>
                  <SettingsRow
                    icon="sell"
                    title={<Trans>Server tag</Trans>}
                    description={
                      tags()?.options.length ? (
                        <Trans>Wear a tag from a server you're in next to your name.</Trans>
                      ) : (
                        <Trans>Servers boosted to Level 2 can set a tag. Join one to wear its tag.</Trans>
                      )
                    }
                    below={
                      <Show when={tags()?.options.length}>
                        <Chips>
                          <button type="button" data-on={!tags()?.current ? "" : undefined} onClick={() => pickTag(null)}>
                            <Trans>None</Trans>
                          </button>
                          <For each={tags()!.options}>
                            {(o) => (
                              <button
                                type="button"
                                data-on={tags()?.current === o.server ? "" : undefined}
                                onClick={() => pickTag(o.server)}
                                title={o.name}
                              >
                                <TagPill server={o.server} tag={o} />
                                <span>{o.name}</span>
                              </button>
                            )}
                          </For>
                        </Chips>
                      </Show>
                    }
                  />
                </SettingsCard>
              </Part>
            </Match>
            <Match when={tab() === "vibe"}>
              <TypingVibeSettings />
            </Match>
          </Switch>
        </Show>
      </div>

      <aside class="side">
        <h3 class="pv-title">
          <Symbol size={18}>visibility</Symbol>
          <Trans>Preview</Trans>
        </h3>
        <div class="mode" role="radiogroup" aria-label={t`Preview`}>
          <button
            role="radio"
            aria-checked={pinWorn() || !previewing()}
            data-on={pinWorn() || !previewing() ? "" : undefined}
            onClick={() => setPinWorn(true)}
          >
            <Trans>Worn</Trans>
          </button>
          <button
            role="radio"
            aria-checked={!pinWorn() && previewing()}
            data-on={!pinWorn() && previewing() ? "" : undefined}
            onClick={() => setPinWorn(false)}
          >
            <Trans>Trying on</Trans>
            <Show when={!pinWorn() && previewing()}>
              <i class="live" />
            </Show>
          </button>
        </div>
        <Card data-profile-theme={colors() ? "" : undefined} style={{...profileTheme(colors()), "background-image":paintGradient(colors())}}>
          <ProfileFrameOverlay frame={previewProfileFrame()} inset="6px" scale={0.5} noCrest />
          <ProfileEffectOverlay effect={previewProfileEffect()} loop />
          <div
            class="banner"
            style={{
              "background-image": profile.data?.animatedBannerURL ? `url('${profile.data.animatedBannerURL}')` : undefined,
            }}
          />
          <div class="avatar" data-fx-anchor="">
            <Avatar size={92} src={user().animatedAvatarURL} fallback={user().displayName} frame={previewFrame()} />
            <span class="dot" />
          </div>
          <div class="who">
            <strong>
              <StyledName style={previewName()}>{user().displayName}</StyledName>
              <Show when={wornTag()}>
                {(w) => (
                  <span class="tag">
                    <TagPill server={w().server} tag={w()} />
                  </span>
                )}
              </Show>
            </strong>
            <span>@{user().username}</span>
          </div>
          <Show when={tab() === "themes"}>
            <div style={{margin:"0 16px 16px", padding:"10px", "border-radius":"10px", "text-align":"center",
              "font-weight":700, background:"var(--md-sys-color-primary)", color:"var(--md-sys-color-on-primary)"}}>
              <Trans>Message</Trans>
            </div>
          </Show>
        </Card>
        <h4>
          <Symbol size={15}>group</Symbol>
          <Trans>In the member list</Trans>
        </h4>
        <Member data-plated={previewPlate() ? "" : undefined}>
          <Nameplate src={previewPlate()} playing />
          <span class="av">
            <Avatar size={34} src={user().animatedAvatarURL} fallback={user().displayName} frame={previewFrame()} />
            <span class="dot" />
          </span>
          <StyledName style={previewName()}>{user().displayName}</StyledName>
          <Show when={wornTag()}>{(w) => <TagPill server={w().server} tag={w()} />}</Show>
        </Member>
        <h4>
          <Symbol size={15}>chat_bubble</Symbol>
          <Trans>In chat</Trans>
        </h4>
        <Member data-chat="">
          <Avatar size={38} src={user().animatedAvatarURL} fallback={user().displayName} frame={previewFrame()} />
          <span class="msg">
            <span class="line">
              <StyledName style={previewName()}>{user().displayName}</StyledName>
              <time>{timeNow()}</time>
            </span>
            <small>
              <Trans>gg, one more?</Trans>
            </small>
          </span>
        </Member>
        <h4>
          <Symbol size={15}>graphic_eq</Symbol>
          <Trans>In voice</Trans>
        </h4>
        <Voice>
          <span class="ring">
            <Avatar size={58} src={user().animatedAvatarURL} fallback={user().displayName} frame={previewFrame()} />
          </span>
          <span class="label">
            <Symbol size={13} fill>mic</Symbol>
            <StyledName style={previewName()}>{user().displayName}</StyledName>
          </span>
        </Voice>
      </aside>

      <Dialog
        show={!!detail()}
        onClose={() => {
          setDetail();
          setTrying();
        }}
        title={detailItem()?.name ?? t`Nothing`}
        minWidth={380}
      >
        <Detail>
          <div class="stage">
            <Switch
              fallback={
                <span class="big">
                  <StyledName style={shop() ? nameStyle(shop()!, detailItem()) : {}}>{user().displayName}</StyledName>
                </span>
              }
            >
              <Match when={detailKind() === "frame"}>
                <Avatar
                  size={112}
                  src={user().animatedAvatarURL}
                  fallback={user().displayName}
                  frame={detailItem()?.image ?? undefined}
                />
              </Match>
              <Match when={detailKind() === "profile_frame"}>
                <span class="pfbig">
                  <ProfileFrameOverlay frame={profileFrameOf(detailItem())} inset="6px" scale={0.45} noCrest />
                </span>
              </Match>
              <Match when={detailKind() === "profile_effect"}>
                <span class="fxbig">
                  <Show when={effectPoster(profileEffectOf(detailItem()))} fallback={<Symbol size={64}>auto_awesome</Symbol>}>
                    {(src) => <img src={src()} alt="" />}
                  </Show>
                </span>
              </Match>
              <Match when={detailKind() === "nameplate"}>
                <span class="platebig">
                  <Nameplate src={detailItem()?.image ?? undefined} playing />
                  <Avatar size={36} src={user().animatedAvatarURL} fallback={user().displayName} />
                  <StyledName style={previewName()}>{user().displayName}</StyledName>
                </span>
              </Match>
            </Switch>
          </div>
          <Show when={detailItem()}>
            {(item) => (
              <span class="rarity" data-rarity={item().rarity}>
                {item().rarity}
              </span>
            )}
          </Show>
          <p>
            <Show
              when={detailWorn()}
              fallback={<Trans>Wear it and everyone sees it on your profile, in chat and in the member list.</Trans>}
            >
              <Trans>You're wearing this right now.</Trans>
            </Show>
          </p>
          <div class="actions">
            <button
              type="button"
              class="ghost"
              onClick={() => {
                setDetail();
                setTrying();
              }}
            >
              <Trans>Close</Trans>
            </button>
            <Show
              when={!detailWorn()}
              fallback={
                <Show when={detailItem()}>
                  <button type="button" class="ghost" disabled={busy()} onClick={() => wear(detailKind()!, null)}>
                    <Trans>Take off</Trans>
                  </button>
                </Show>
              }
            >
              <button type="button" class="wear" disabled={busy()} onClick={() => wear(detailKind()!, detailItem() ?? null)}>
                <Symbol size={18}>check</Symbol>
                <Show when={detailItem()} fallback={<Trans>Use this</Trans>}>
                  <Trans>Wear</Trans>
                </Show>
              </button>
            </Show>
          </div>
        </Detail>
      </Dialog>
    </Layout>
    </div>
  );
}

const Layout = styled("div", {
  base: {
    display: "grid",
    // narrow: the pickers, then the preview under them
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: "28px",
    alignItems: "start",
    paddingBottom: "24px",
    // wide enough: the preview gets its own sticky column behind a rule
    "@container decorations (min-width: 640px)": {
      gridTemplateColumns: "minmax(0, 1fr) 280px",
      "& .side": {
        position: "sticky",
        top: "12px",
        paddingLeft: "22px",
        borderLeft: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
      },
    },
    "@container decorations (min-width: 960px)": { gridTemplateColumns: "minmax(0, 1fr) 304px" },
    // stacked: a readable width, behind a rule
    "@container decorations (max-width: 639px)": {
      "& .side": {
        width: "100%",
        maxWidth: "460px",
        paddingTop: "20px",
        borderTop: "1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 9%, transparent)",
      },
    },
    "& .main": { display: "flex", flexDirection: "column", gap: "18px", minWidth: 0 },
    "& .lead": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      margin: 0,
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface-variant)",
      "& svg, & span:first-child": { color: "var(--md-sys-color-primary)" },
    },
    "& .side": {
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      gap: "10px",
    },
    "& .side h3": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      margin: 0,
      fontSize: "16px",
      fontWeight: 900,
    },
    "& .side .trying": {
      marginLeft: "auto",
      padding: "2px 8px",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 800,
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, transparent)",
    },
    "& .side .mode": {
      display: "flex",
      padding: "3px",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container)",
      "& button": {
        flex: 1,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "6px",
        height: "30px",
        border: "none",
        borderRadius: "8px",
        cursor: "pointer",
        fontSize: "13px",
        fontWeight: 700,
        color: "var(--md-sys-color-on-surface-variant)",
        background: "transparent",
        transition: "background 0.15s, color 0.15s",
        "&[data-on]": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-highest)" },
      },
      "& .live": { width: "6px", height: "6px", borderRadius: "50%", background: "#10b981" },
    },
    "& .side h4": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      margin: "8px 0 0",
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});

const Banner = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "16px 18px",
    borderRadius: "18px",
    background: "color-mix(in srgb, var(--md-sys-color-primary) 14%, var(--md-sys-color-surface-container))",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 28%, transparent)",
    "& .coin": {
      flexShrink: 0,
      display: "grid",
      placeItems: "center",
      width: "46px",
      height: "46px",
      borderRadius: "14px",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    flexWrap: "wrap",
    "& .text": { flex: "1 1 240px", minWidth: 0, display: "flex", flexDirection: "column", gap: "3px" },
    "& strong": { fontSize: "15px", fontWeight: 900 },
    "& .text span": { fontSize: "13px", lineHeight: 1.45, color: "var(--md-sys-color-on-surface-variant)" },
    "& button": {
      flexShrink: 0,
      height: "38px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.08)" },
    },
  },
});

const Tabs = styled("div", {
  base: {
    // every tab visible: a grid that wraps, never a hidden scroll
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))",
    gap: "6px",
    padding: "6px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-low)",
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      justifyContent: "center",
      minWidth: 0,
      height: "40px",
      padding: "0 10px",
      border: "none",
      borderRadius: "11px",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis",
      transition: "background 0.15s, color 0.15s, transform 0.15s cubic-bezier(.34,1.56,.64,1)",
      "&:active": { transform: "scale(0.96)" },
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
    },
    "& button[data-on]": {
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-highest)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 45%, transparent)",
    },
    "& button[data-on] > :first-child": { color: "var(--md-sys-color-primary)" },
  },
});

const Tools = styled("div", {
  base: {
    display: "flex",
    gap: "10px",
    alignItems: "center",
    "& > :first-child": { flex: 1, minWidth: 0 },
  },
});

const Part = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    "& + &": { marginTop: "14px" },
    "& h3": { margin: 0, fontSize: "18px", fontWeight: 900 },
    "& > p": { margin: "0 0 10px", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(124px, 1fr))",
    gap: "10px",
    "&[data-wide]": { gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))" },
    "& .fxmini": {
      display: "grid",
      placeItems: "center",
      width: "72px",
      height: "60px",
      color: "var(--md-sys-color-primary)",
      "& img": { width: "100%", height: "100%", objectFit: "contain" },
    },
    "& .pfmini": {
      position: "relative",
      display: "block",
      width: "84px",
      height: "60px",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .platerow": {
      position: "relative",
      isolation: "isolate",
      overflow: "hidden",
      display: "flex",
      alignItems: "center",
      gap: "8px",
      width: "100%",
      height: "42px",
      padding: "0 10px",
      borderRadius: "10px",
      fontSize: "14px",
      fontWeight: 700,
      textShadow: "0 1px 4px rgba(0, 0, 0, 0.6)",
      background: "var(--md-sys-color-surface-container)",
    },
    "& .platerow > span:last-child": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  },
});

const Tile = styled("button", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    padding: "16px 10px 12px",
    border: "none",
    borderRadius: "16px",
    cursor: "pointer",
    font: "inherit",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    transition: "transform 0.15s, box-shadow 0.15s, background 0.15s",
    _hover: { transform: "translateY(-2px)", background: "var(--md-sys-color-surface-container-high)" },
    "&[data-trying]": { boxShadow: "inset 0 0 0 2px color-mix(in srgb, var(--md-sys-color-primary) 55%, transparent)" },
    "&[data-on]": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-on-surface)" },
    "& .art": {
      display: "grid",
      placeItems: "center",
      width: "100%",
      height: "84px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .sample": {
      maxWidth: "100%",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "17px",
      fontWeight: 800,
    },
    "& .name": {
      maxWidth: "100%",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: "13.5px",
      fontWeight: 800,
    },
    "& .price": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .rarity": {
      fontSize: "11px",
      fontWeight: 800,
      textTransform: "capitalize",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .rarity[data-rarity=rare]": { color: "#38bdf8" },
    "& .rarity[data-rarity=epic]": { color: "#a78bfa" },
    "& .rarity[data-rarity=mythic]": { color: "#ff68d2" },
    "& .rarity[data-rarity=legendary]": { color: "#f59e0b" },
    "& .badge": {
      position: "absolute",
      top: "8px",
      right: "8px",
      display: "grid",
      placeItems: "center",
      width: "24px",
      height: "24px",
      borderRadius: "50%",
    },
    "& .badge.on": { color: "var(--md-sys-color-surface)", background: "var(--md-sys-color-on-surface)" },
    "& .badge.lock": { color: "#1f1300", background: "#f59e0b" },
  },
});

const Card = styled("div", {
  base: {
    position: "relative",
    overflow: "hidden",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .banner": {
      height: "104px",
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundColor: "color-mix(in srgb, var(--md-sys-color-primary) 30%, var(--md-sys-color-surface-container-high))",
    },
    "& .avatar": {
      position: "relative",
      margin: "-48px 0 0 16px",
      width: "fit-content",
      borderRadius: "50%",
      boxShadow: "0 0 0 5px var(--md-sys-color-surface-container)",
    },
    "& .dot": {
      position: "absolute",
      right: "4px",
      bottom: "4px",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      background: "#10b981",
      boxShadow: "0 0 0 4px var(--md-sys-color-surface-container)",
    },
    "& .who": { display: "flex", flexDirection: "column", gap: "2px", padding: "10px 16px 16px" },
    "& .who strong": { display: "flex", alignItems: "center", gap: "8px", fontSize: "19px", fontWeight: 900 },
    "& .who span": { fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Member = styled("div", {
  base: {
    position: "relative",
    isolation: "isolate",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 12px",
    borderRadius: "14px",
    fontSize: "15px",
    fontWeight: 700,
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .av": { position: "relative", display: "grid" },
    "& .av .dot": {
      position: "absolute",
      right: "-1px",
      bottom: "-1px",
      width: "11px",
      height: "11px",
      borderRadius: "50%",
      background: "#10b981",
      boxShadow: "0 0 0 3px var(--md-sys-color-surface-container)",
    },
    "&[data-chat]": { alignItems: "flex-start" },
    "& .msg": { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
    "& .line": { display: "flex", alignItems: "baseline", gap: "8px" },
    "& time": { fontSize: "11.5px", fontWeight: 500, color: "var(--md-sys-color-outline)" },
    "& small": { fontSize: "14px", fontWeight: 400, color: "var(--md-sys-color-on-surface)" },
  },
});

/** A voice tile like the call grid: you, speaking */
const Voice = styled("div", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    height: "132px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container)",
    boxShadow: "inset 0 0 0 2px #10b981",
    "& .ring": { borderRadius: "50%", boxShadow: "0 0 0 3px #10b981", animation: "gangioBob 2.4s ease-in-out infinite" },
    "& .label": {
      position: "absolute",
      left: "8px",
      bottom: "8px",
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      maxWidth: "calc(100% - 16px)",
      padding: "3px 8px",
      borderRadius: "8px",
      fontSize: "12.5px",
      fontWeight: 700,
      background: "rgba(0, 0, 0, 0.55)",
      color: "#fff",
    },
  },
});

const Chips = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "36px",
      padding: "0 12px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& button[data-on]": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 8%, transparent)",
    },
  },
});

const Swatch = styled("label", {
  base: {
    position: "relative",
    display: "block",
    width: "34px",
    height: "34px",
    borderRadius: "50%",
    cursor: "pointer",
    boxShadow: "0 0 0 2px var(--md-sys-color-surface-container), 0 0 0 4px var(--md-sys-color-outline-variant)",
    "& input": { position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer" },
  },
});

const Detail = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "12px",
    textAlign: "center",
    "& .fxbig": {
      display: "grid",
      placeItems: "center",
      width: "180px",
      height: "150px",
      color: "var(--md-sys-color-primary)",
      "& img": { width: "100%", height: "100%", objectFit: "contain" },
    },
    "& .pfbig": {
      position: "relative",
      display: "block",
      width: "180px",
      height: "124px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .platebig": {
      position: "relative",
      isolation: "isolate",
      overflow: "hidden",
      display: "flex",
      alignItems: "center",
      gap: "12px",
      width: "300px",
      maxWidth: "100%",
      height: "58px",
      padding: "0 14px",
      borderRadius: "12px",
      fontSize: "17px",
      fontWeight: 800,
      textAlign: "left",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "0 14px 30px -14px rgba(0, 0, 0, 0.7)",
    },
    "& .stage": {
      display: "grid",
      placeItems: "center",
      width: "100%",
      minHeight: "170px",
      borderRadius: "18px",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .big": { fontSize: "30px", fontWeight: 900 },
    "& .rarity": {
      padding: "2px 10px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 800,
      textTransform: "capitalize",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .rarity[data-rarity=rare]": { color: "#38bdf8" },
    "& .rarity[data-rarity=epic]": { color: "#a78bfa" },
    "& .rarity[data-rarity=mythic]": { color: "#ff68d2" },
    "& .rarity[data-rarity=legendary]": { color: "#f59e0b" },
    "& p": { margin: 0, maxWidth: "320px", fontSize: "13px", lineHeight: 1.5, color: "var(--md-sys-color-on-surface-variant)" },
    "& .actions": { display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%", marginTop: "4px" },
    "& .actions button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      height: "38px",
      padding: "0 16px",
      border: "none",
      borderRadius: "10px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 800,
      _disabled: { opacity: 0.5, cursor: "default" },
    },
    "& .ghost": { color: "var(--md-sys-color-on-surface)", background: "transparent", _hover: { textDecoration: "underline" } },
    "& .wear": { color: "#fff", background: "#10b981", _hover: { filter: "brightness(1.08)" } },
  },
});

const ErrorText = styled("div", { base: { color: "var(--md-sys-color-error)", fontSize: "13px" } });
