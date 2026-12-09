import { Match, Show, Switch } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import type { User } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { UserContextMenu } from "@revolt/app";
import { BoosterIcon } from "@revolt/app/interface/BoosterIcon";
import { ServerTag } from "@revolt/app/interface/ServerTag";
import { frameFor } from "@revolt/common/lib/gangio";
import { Markdown } from "@revolt/markdown";
import { useModals } from "@revolt/modal";
import { Avatar, NameGlow, Profile, UserStatus } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * Profile shown next to a DM: same look as the profile card
 */
export function DMProfilePanel(props: { user: User }) {
  const { t, i18n } = useLingui();
  const { openModal } = useModals();

  const query = useQuery(() => ({
    queryKey: ["profile", props.user.id],
    queryFn: () => props.user.fetchProfile(),
  }));

  const banner = () => query.data?.animatedBannerURL;
  const openFull = () => openModal({ type: "user_profile", user: props.user });
  const since = () =>
    props.user.createdAt.toLocaleDateString(i18n().locale, { day: "numeric", month: "long", year: "numeric" });

  return (
    <Panel>
      <div class="banner-wrap">
        <div
          class="banner"
          data-empty={banner() ? undefined : ""}
          style={banner() ? { "background-image": `url('${banner()}')` } : undefined}
          onClick={openFull}
        />
        <div class={actions}>
          <Show when={!props.user.self && !props.user.bot}>
            <Switch>
              <Match when={props.user.relationship === "None"}>
                <button class={pill} data-accent="" onClick={() => props.user.addFriend()}>
                  <Symbol size={18}>person_add</Symbol>
                  <span>{t`Add friend`}</span>
                </button>
              </Match>
              <Match when={props.user.relationship === "Incoming"}>
                <button class={pill} data-accent="" onClick={() => props.user.addFriend()}>
                  <Symbol size={18}>how_to_reg</Symbol>
                  <span>{t`Accept`}</span>
                </button>
                <button
                  class={pill}
                  use:floating={{ tooltip: { placement: "top", content: t`Decline` } }}
                  onClick={() => props.user.removeFriend()}
                >
                  <Symbol size={18}>close</Symbol>
                </button>
              </Match>
              <Match when={props.user.relationship === "Outgoing"}>
                <button
                  class={pill}
                  use:floating={{ tooltip: { placement: "top", content: t`Cancel friend request` } }}
                  onClick={() => props.user.removeFriend()}
                >
                  <Symbol size={18}>schedule_send</Symbol>
                  <span>{t`Pending`}</span>
                </button>
              </Match>
            </Switch>
          </Show>
          <button
            class={pill}
            aria-label={t`More`}
            use:floating={{
              contextMenu: () => <UserContextMenu user={props.user} />,
              contextMenuHandler: "click",
            }}
          >
            <Symbol size={18}>more_horiz</Symbol>
          </button>
        </div>
      </div>

      <div class="head">
        <div class="avatar">
          <Avatar
            src={props.user.animatedAvatarURL}
            frame={frameFor(props.user.id) ?? undefined}
            size={80}
            holepunch="bottom-right"
            interactive
            onClick={openFull}
            overlay={<UserStatus.Graphic status={props.user.presence} />}
          />
        </div>
        <Show when={props.user.status?.text}>
          <div class="bubble" title={props.user.status?.text ?? undefined}>
            <span class="text">{props.user.status?.text}</span>
            <i class="dot a" />
            <i class="dot b" />
          </div>
        </Show>
        <div class="badges">
          <Profile.Badges user={props.user} compact />
        </div>
      </div>

      <div class="identity">
        <div class="name" onClick={openFull}>
          <NameGlow userId={props.user.id}>{props.user.displayName}</NameGlow>
        </div>
        <div class="handle">
          <span>@{props.user.username}</span>
          <ServerTag userId={props.user.id} />
          <BoosterIcon userId={props.user.id} size={14} />
        </div>
      </div>

      <div class="body">
        <Show when={query.data?.content}>
          <section>
            <h4>{t`About me`}</h4>
            <div class="bio">
              <Markdown content={query.data?.content ?? ""} />
            </div>
          </section>
        </Show>
        <section>
          <h4>{t`Member since`}</h4>
          <div class="since">
            <img src="/assets/web/android-chrome-192x192.png" alt="" />
            {since()}
          </div>
        </section>
        <Profile.Activity userId={props.user.id} />
      </div>

      <div class="mutuals">
        <Profile.Mutuals user={props.user} />
      </div>

      <button class="full" onClick={openFull}>
        {t`View full profile`}
        <Symbol size={16}>arrow_forward</Symbol>
      </button>
    </Panel>
  );
}

const BG = "var(--md-sys-color-surface-container-low)";

const actions = css({
  position: "absolute",
  top: "10px",
  right: "10px",
  display: "flex",
  gap: "6px",
});

const pill = css({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "5px",
  minWidth: "32px",
  height: "32px",
  padding: "0 8px",
  border: "none",
  borderRadius: "999px",
  cursor: "pointer",
  font: "inherit",
  fontSize: "12px",
  fontWeight: 700,
  color: "#fff",
  background: "rgba(0, 0, 0, 0.5)",
  backdropFilter: "blur(12px)",
  boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.12)",
  transition: "background 0.15s, transform 0.15s",
  _hover: { background: "rgba(0, 0, 0, 0.7)", transform: "translateY(-1px)" },
  _active: { transform: "scale(0.96)" },
  "& span": { paddingRight: "2px" },
  "&[data-accent]": {
    background: "#10b981",
    boxShadow: "0 4px 14px -4px rgba(16, 185, 129, 0.8)",
    _hover: { background: "#0ea371" },
  },
});

const Panel = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    borderRadius: "var(--borderRadius-xl)",
    overflow: "hidden",
    background: BG,
    color: "var(--md-sys-color-on-surface)",
    "& .banner-wrap": { position: "relative" },
    "& .banner": {
      height: "120px",
      backgroundSize: "cover",
      backgroundPosition: "center",
      cursor: "pointer",
    },
    "& .banner[data-empty]": {
      background:
        "linear-gradient(135deg, color-mix(in srgb, var(--md-sys-color-primary) 85%, black), color-mix(in srgb, var(--md-sys-color-tertiary, var(--md-sys-color-primary)) 70%, black))",
    },
    "& .head": {
      position: "relative",
      display: "flex",
      justifyContent: "flex-end",
      minHeight: "48px",
      padding: "10px 12px 0 112px",
    },
    "& .avatar": {
      position: "absolute",
      top: "-46px",
      left: "14px",
      padding: "5px",
      borderRadius: "50%",
      background: BG,
    },
    "& .bubble": {
      position: "absolute",
      bottom: "calc(100% + 8px)",
      left: "100px",
      maxWidth: "180px",
      padding: "6px 11px",
      borderRadius: "14px",
      fontSize: "12px",
      fontWeight: 600,
      lineHeight: 1.35,
      background: BG,
      boxShadow: "0 6px 18px -6px rgba(0, 0, 0, 0.45)",
    },
    "& .bubble .text": { lineClamp: "2", wordBreak: "break-word" },
    "& .bubble .dot": { position: "absolute", borderRadius: "50%", background: BG },
    "& .bubble .dot.a": { width: "9px", height: "9px", left: "6px", bottom: "-6px" },
    "& .bubble .dot.b": { width: "5px", height: "5px", left: "0", bottom: "-12px" },
    "& .badges": { display: "flex", alignItems: "center", maxWidth: "100%" },
    "& .badges:has(img, svg)": {
      padding: "4px 6px",
      borderRadius: "10px",
      background: "var(--md-sys-color-surface-container)",
    },
    "& .badges > div": { gap: "4px", justifyContent: "flex-end" },
    "& .badges img, & .badges svg": { width: "18px !important", height: "18px !important" },
    "& .identity": { display: "flex", flexDirection: "column", gap: "3px", padding: "10px 18px 12px" },
    "& .identity .name": {
      width: "fit-content",
      maxWidth: "100%",
      fontSize: "21px",
      fontWeight: 800,
      lineHeight: 1.15,
      wordBreak: "break-word",
      cursor: "pointer",
    },
    "& .identity .handle": {
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "6px",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .body": {
      display: "flex",
      flexDirection: "column",
      gap: "16px",
      margin: "0 12px",
      padding: "14px",
      borderRadius: "16px",
      background: "var(--md-sys-color-surface-container)",
    },
    "& .body section": { display: "flex", flexDirection: "column", gap: "6px" },
    "& .body h4": {
      margin: 0,
      fontSize: "11px",
      fontWeight: 700,
      textTransform: "uppercase",
      letterSpacing: "0.06em",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .body .bio": { fontSize: "14px", lineHeight: 1.5, wordBreak: "break-word", userSelect: "text" },
    "& .body .since": { display: "flex", alignItems: "center", gap: "8px", fontSize: "14px", fontWeight: 500 },
    "& .body .since img": { width: "18px", height: "18px", borderRadius: "5px" },
    "& .mutuals": { display: "flex", flexDirection: "column", gap: "8px", padding: "12px 12px 0" },
    "& .mutuals:empty": { display: "none" },
    "& .full": {
      alignSelf: "flex-start",
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      margin: "10px 14px 16px",
      padding: "2px 4px",
      border: "none",
      background: "none",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      color: "var(--md-sys-color-primary)",
      _hover: { textDecoration: "underline" },
    },
  },
});
