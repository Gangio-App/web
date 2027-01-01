import { BioMarkdown } from "@revolt/ui/components/features/profiles/BioMarkdown";
import { AccountNotice } from "@revolt/ui/components/floating/AccountNotice";
import { JSX, Match, Show, Switch, createMemo, createSignal } from "solid-js";

import { useLingui } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { UserContextMenu } from "@revolt/app";
import { BotTag } from "@revolt/app/interface/BotTag";
import { GenesisIcon } from "@revolt/app/interface/GenesisIcon";
import { ServerTag as GangServerTag } from "@revolt/app/interface/ServerTag";
import { frameFor, privateProfileFor } from "@revolt/common/lib/gangio";
import { useProfileDetails, paintGradient, profileTheme } from "@revolt/common/lib/ProfileDetails";
import { useClient } from "@revolt/client";
import { userInformation } from "@revolt/markdown/users";
import { useModals } from "@revolt/modal";

import { ProfileEffectOverlay } from "@revolt/app/interface/ProfileEffect";
import { Avatar, UserStatus } from "../design";
import { NameGlow, Profile } from "../features";
import { ColouredText } from "../utils/ColouredText";
import { Symbol } from "../utils/Symbol";
import { ProfileFrameOverlay } from "@revolt/app/interface/ProfileFrame";
import { floating as attachFloating, floatingElements } from "@revolt/ui/directives";

/**
 * User Card
 */
export function UserCard(
  props: JSX.Directives["floating"]["userCard"] &
    object & { onClose: () => void },
) {
  const { t } = useLingui();
  const { openModal } = useModals();
  const dmError = () => t`Couldn't open a DM. They may only accept messages from friends.`;
  const [message, setMessage] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  const info = createMemo(() => userInformation(props.user, props.member));
  const limited = () => privateProfileFor(props.user);
  const details = useProfileDetails(() => props.user);
  const client = useClient();

  // the voice channel they are in right now, if we can see it
  const voiceChannel = createMemo(() =>
    client().channels.find((c) => !!c.voiceParticipants?.has(props.user.id)),
  );

  const query = useQuery(() => ({
    queryKey: ["profile", props.user.id],
    enabled: !limited(),
    queryFn: () => props.user.fetchProfile(),
  }));

  function openFull() {
    openModal({ type: "user_profile", user: props.user });
    props.onClose();
  }

  function sendMessage(e?: Event) {
    e?.preventDefault();
    const content = message().trim();
    if (!content) return;
    props.user
      .openDM()
      .then((channel) => channel.sendMessage({ content }))
      .then(() => setMessage(""))
      .catch(() => openModal({ type: "error2", error: new Error(dmError()) }));
  }

  const presenceLabel = () => {
    switch (props.user.presence) {
      case "Online":
        return t`Online`;
      case "Idle":
        return t`Idle`;
      case "Focus":
        return t`Focus`;
      case "Busy":
        return t`Do not disturb`;
      default:
        return t`Offline`;
    }
  };

  function openEdit(e: MouseEvent) {
    e.stopPropagation();
    props.onClose();
    setTimeout(() => openModal({ type: "settings", config: "user", page: "profile" }), 0);
  }

  function openImage(e: MouseEvent, bannerImage = false) {
    e.stopPropagation();
    const file = bannerImage ? query.data?.banner : props.user.avatar;
    if (!file || (bannerImage && limited())) {
      return props.user.self ? openEdit(e) : openFull();
    }
    props.onClose();
    setTimeout(() => openModal({ type: "image_viewer", file }), 0);
  }

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  const banner = () => !limited() && query.data?.animatedBannerURL;
  const username = () => props.user.username;
  const placeholder = () => t`Message @${username()}`;

  return (
    <div data-profile-theme={details()?.gradient ? "" : undefined} style={{ position: "relative", "border-radius": "22px", ...profileTheme(details()?.gradient) }}>
    <Show when={!limited()}>
      <ProfileFrameOverlay userId={props.user.id} />
      <ProfileEffectOverlay userId={props.user.id} />
    </Show>
    <div
      style={{ "background-image": paintGradient(details()?.gradient) }}
      use:invisibleScrollable={{ class: base() }}
      onMouseDown={(e) => {
        const target = e.target as HTMLElement;
        // keep inputs focusable
        if (!target.closest("input, textarea, [contenteditable=true]")) {
          e.preventDefault();
        }
        // close any open context menu (e.g. the 3-dots menu) when clicking elsewhere on the card
        if (!target.closest("[data-user-card-more]")) {
          for (const el of floatingElements()) {
            if (el.show()?.contextMenu) el.hide();
          }
        }
        e.stopImmediatePropagation();
      }}
    >
      <Show when={privateProfileFor(props.user)}>
        <PrivateStrip>
          <Symbol size={16} fill>
            lock
          </Symbol>
          {t`Private Profile`}
        </PrivateStrip>
      </Show>

      {/* Banner and actions */}
      <BannerWrap>
        <Banner
          data-empty={banner() ? undefined : ""}
          style={banner() ? { "background-image": `url('${banner()}')` } : undefined}
          onClick={(e) => openImage(e, true)}
        />
        <div class={actions}>
          <Show when={props.user.self}>
            <button
              class={pill}
              use:floating={{ tooltip: { placement: "top", content: t`Edit profile` } }}
              onClick={openEdit}
            >
              <Symbol size={18}>edit</Symbol>
            </button>
          </Show>

          <Show when={!props.user.self && !props.user.bot}>
            <Switch>
              <Match when={props.user.relationship === "None"}>
                <button class={pill} data-accent="" disabled={busy()} onClick={() => act(() => props.user.addFriend())}>
                  <Symbol size={18}>person_add</Symbol>
                  <span>{t`Add friend`}</span>
                </button>
              </Match>
              <Match when={props.user.relationship === "Incoming"}>
                <button class={pill} data-accent="" disabled={busy()} onClick={() => act(() => props.user.addFriend())}>
                  <Symbol size={18}>how_to_reg</Symbol>
                  <span>{t`Accept`}</span>
                </button>
              </Match>
              <Match when={props.user.relationship === "Outgoing"}>
                <button
                  class={pill}
                  disabled={busy()}
                  use:floating={{ tooltip: { placement: "top", content: t`Cancel friend request` } }}
                  onClick={() => act(() => props.user.removeFriend())}
                >
                  <Symbol size={18}>schedule_send</Symbol>
                  <span>{t`Pending`}</span>
                </button>
              </Match>
              <Match when={props.user.relationship === "Friend"}>
                <button
                  class={pill}
                  use:floating={{ tooltip: { placement: "top", content: t`You're friends` } }}
                  onClick={openFull}
                >
                  <Symbol size={18} fill>group</Symbol>
                </button>
              </Match>
            </Switch>
          </Show>

          <button
            class={pill}
            data-user-card-more=""
            aria-label={t`More`}
            use:floating={{
              contextMenu: () => <UserContextMenu user={props.user} member={props.member} />,
              contextMenuHandler: "click",
            }}
          >
            <Symbol size={18}>more_horiz</Symbol>
          </button>
        </div>
      </BannerWrap>

      {/* Avatar, status bubble and badges */}
      <Head>
        <AvatarRing
          type="button" aria-label={t`View full profile`}
          data-fx-anchor=""
          onMouseDown={(e: MouseEvent) => e.stopPropagation()}
          onClick={(e: MouseEvent) => openImage(e)}
          ref={(el: HTMLElement) => attachFloating(el, () => ({ tooltip: { placement: "top", content: presenceLabel() } }))}
        >
          <Avatar
            src={props.user.animatedAvatarURL}
            frame={frameFor(props.user.id) ?? undefined}
            size={80}
            holepunch="bottom-right"
            overlay={<UserStatus.Graphic status={props.user.presence} userId={props.user?.id} />}
          />
        </AvatarRing>

        <Show when={!limited() && props.user.status?.text}>
          <Bubble title={props.user.status?.text ?? undefined}>
            <span class="text">{props.user.status?.text}</span>
            <i class="dot a" />
            <i class="dot b" />
          </Bubble>
        </Show>

      </Head>

      {/* Name */}
      <Identity>
        <Show
          when={info().colour?.includes("gradient")}
          fallback={
            <div class="name" style={{ color: info().colour ?? "var(--md-sys-color-on-surface)" }} onClick={openFull}>
              <NameGlow userId={props.user.id}>{info().username}</NameGlow>
              <Show when={!limited()}><GenesisIcon userId={props.user.id} size={18} /></Show>
            </div>
          }
        >
          <div class="name" onClick={openFull}>
            <ColouredText colour={info().colour!}>{info().username}</ColouredText>
            <Show when={!limited()}><GenesisIcon userId={props.user.id} size={18} /></Show>
          </div>
        </Show>
        <div class="handle">
          <span class="user" onClick={openFull}>
            @{username()}
          </span>
          <Show when={!limited()}><GangServerTag userId={props.user.id} /></Show>
          <Show when={props.user.bot}>
            {/* Gennie, Gangio's own app, gets APP instead of BOT */}
            <BotTag userId={props.user.id} />
          </Show>
        </div>
        <Show when={!limited()}><Badges>
          <Profile.Badges user={props.user} compact onOpen={props.onClose} />
        </Badges></Show>
        <AccountNotice flags={props.user.flags} />
      </Identity>

      {/* Bio, activity and roles */}
      <Body>
        <Show when={privateProfileFor(props.user)}>
          <PrivateNote>
            {(() => {
              const name = info().username;
              return privateProfileFor(props.user) === "friends"
                ? t`${name}'s profile is private, so some info is hidden. Add them as a friend to see more.`
                : t`${name}'s profile is private, so some info is hidden.`;
            })()}
          </PrivateNote>
        </Show>
        <Show when={!privateProfileFor(props.user) && query.data?.content}>
          <section>
            <h4>{t`About me`}</h4>
            <div class="bio"><BioMarkdown user={props.user} content={query.data?.content ?? ""} /></div>
          </section>
        </Show>

        <Show when={!limited() && voiceChannel()}>
          {(channel) => (
            <VoiceRow
              href={
                channel().serverId
                  ? `/server/${channel().serverId}/channel/${channel().id}`
                  : `/channel/${channel().id}`
              }
              onClick={() => props.onClose()}
              ref={(el: HTMLElement) =>
                attachFloating(el, () => ({
                  tooltip: {
                    placement: "top",
                    content: channel().server
                      ? t`Join ${channel().name ?? ""} in ${channel().server!.name}`
                      : t`Join the call`,
                  },
                }))
              }
            >
              <Symbol size={18} fill>volume_up</Symbol>
              <span class="where">
                <span class="label">{t`In voice`}</span>
                <span class="name">
                  {channel().name ?? channel().recipient?.displayName}
                  <Show when={channel().server}>
                    {" · "}
                    {channel().server!.name}
                  </Show>
                </span>
              </span>
              <span class="join">{t`Join`}</span>
            </VoiceRow>
          )}
        </Show>

        <Show when={!limited()}><Profile.Activity userId={props.user.id} /></Show>

        <Show when={!limited() && props.member}>
          <Profile.Roles member={props.member} />
        </Show>

        <Show when={!props.user.self && !limited()}>
          <Profile.Note userId={props.user.id} />
        </Show>

        <button class={css(fullLink)} onClick={openFull}>
          {t`View full profile`}
          <Symbol size={16}>arrow_forward</Symbol>
        </button>

        <Show when={props.user.self}>
          <button
            class={css(editButton)}
            onClick={openEdit}
          >
            <Symbol size={18}>edit</Symbol>
            {t`Edit profile`}
          </button>
        </Show>
      </Body>

      {/* Quick message */}
      <Show when={!props.user.self && !props.user.bot}>
        <Composer onSubmit={(e: Event) => sendMessage(e)}>
          <input
            placeholder={placeholder()}
            value={message()}
            onInput={(e) => setMessage(e.currentTarget.value)}
            onContextMenu={(e) => e.stopPropagation()}
          />
          <button type="submit" aria-label={t`Send`} disabled={!message().trim()}>
            <Symbol size={18} fill>send</Symbol>
          </button>
        </Composer>
      </Show>
    </div>
    </div>
  );
}

const editButton = {
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "8px",
  width: "100%",
  height: "42px",
  marginTop: "4px",
  border: "none",
  borderRadius: "12px",
  cursor: "pointer",
  font: "inherit",
  fontSize: "14.5px",
  fontWeight: 700,
  color: "var(--md-sys-color-on-surface)",
  background: "var(--md-sys-color-surface-container-highest)",
  transition: "background 0.15s, transform 0.12s",
  _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 14%, var(--md-sys-color-surface-container-highest))" },
  "&:active": { transform: "scale(0.98)" },
} as const;

const CARD_BG = "var(--md-sys-color-surface-container-low)";

const base = cva({
  base: {
    color: "var(--md-sys-color-on-surface)",
    background: CARD_BG,
    boxShadow: "0 18px 48px -12px rgba(0, 0, 0, 0.45), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 7%, transparent)",
    width: "310px",
    maxHeight: "min(680px, calc(100dvh - 24px))",
    borderRadius: "22px",
    overflowY: "auto",
    overflowX: "hidden",
    position: "relative",
    display: "flex",
    flexDirection: "column",
  },
});

const BannerWrap = styled("div", {
  base: { position: "relative", width: "100%", flexShrink: 0 },
});

const Banner = styled("div", {
  base: {
    height: "116px",
    width: "100%",
    backgroundSize: "cover",
    backgroundPosition: "center",
    cursor: "pointer",
    "&[data-empty]": {
      background:
        "linear-gradient(135deg, color-mix(in srgb, var(--md-sys-color-primary) 85%, black), color-mix(in srgb, var(--md-sys-color-tertiary, var(--md-sys-color-primary)) 70%, black))",
    },
  },
});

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
  _disabled: { opacity: 0.6, cursor: "default" },
  "& span": { paddingRight: "2px" },
  "&[data-accent]": {
    background: "#10b981",
    boxShadow: "0 4px 14px -4px rgba(16, 185, 129, 0.8)",
    _hover: { background: "#0ea371" },
  },
});

const Head = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    justifyContent: "flex-end",
    minHeight: "44px",
  },
});

const AvatarRing = styled("button", {
  base: {
    border: "none", display: "grid", zIndex: 1,
    "& > *": { pointerEvents: "none" },
    _focusVisible: { outline: "2px solid var(--md-sys-color-primary)", outlineOffset: "2px" },
    position: "absolute",
    top: "-46px",
    left: "14px",
    padding: "5px",
    borderRadius: "50%",
    background: CARD_BG,
    cursor: "pointer",
  },
});

const Bubble = styled("div", {
  base: {
    position: "absolute",
    bottom: "calc(100% + 8px)",
    left: "100px",
    maxWidth: "170px",
    padding: "6px 11px",
    borderRadius: "14px",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: 1.35,
    color: "var(--md-sys-color-on-surface)",
    background: CARD_BG,
    boxShadow: "0 6px 18px -6px rgba(0, 0, 0, 0.45)",
    cursor: "default",
    "& .text": {
      lineClamp: "2",
      wordBreak: "break-word",
    },
    "& .dot": { position: "absolute", borderRadius: "50%", background: CARD_BG },
    "& .dot.a": { width: "9px", height: "9px", left: "6px", bottom: "-6px" },
    "& .dot.b": { width: "5px", height: "5px", left: "0", bottom: "-12px" },
  },
});

const Badges = styled("div", {
  base: {
    display: "flex",
    marginTop: "6px",
    "&:not(:has(img, svg))": { display: "none" },
    "& > div": { gap: "6px", flexWrap: "wrap" },
    "& img, & svg": { width: "20px !important", height: "20px !important" },
  },
});

const Identity = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3px",
    padding: "10px 18px 12px",
    "& .name": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      width: "fit-content",
      maxWidth: "100%",
      fontSize: "21px",
      fontWeight: 800,
      lineHeight: 1.15,
      letterSpacing: "-0.01em",
      wordBreak: "break-word",
      cursor: "pointer",
    },
    "& .handle": { display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px", minWidth: 0 },
    "& .user": {
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
      cursor: "pointer",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
    "& .bot": {
      padding: "1px 5px",
      borderRadius: "5px",
      fontSize: "10px",
      fontWeight: 800,
      letterSpacing: "0.05em",
      color: "#fff",
      background: "#5865f2",
    },
  },
});

const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    margin: "0 12px 12px",
    padding: "14px 12px 10px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container)",
    "& section": { display: "flex", flexDirection: "column", gap: "6px", padding: "0 4px" },
    "& h4": {
      margin: 0,
      fontSize: "11px",
      fontWeight: 700,
      textTransform: "uppercase",
      letterSpacing: "0.06em",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .bio": {
      margin: 0,
      fontSize: "13px",
      lineHeight: 1.5,
      whiteSpace: "pre-wrap",
      wordBreak: "break-word",
      color: "var(--md-sys-color-on-surface)",
      "& p": { margin: 0 },
      "& :is(ul,ol)": { paddingInlineStart: "18px" },
      "& pre": { overflowX: "auto", maxWidth: "100%" },
    },
  },
});

const fullLink = {
  alignSelf: "flex-start",
  display: "inline-flex",
  alignItems: "center",
  gap: "4px",
  padding: "2px 4px",
  border: "none",
  background: "none",
  cursor: "pointer",
  font: "inherit",
  fontSize: "12px",
  fontWeight: 700,
  color: "var(--md-sys-color-primary)",
  _hover: { textDecoration: "underline" },
} as const;

const Composer = styled("form", {
  base: {
    position: "sticky",
    bottom: 0,
    display: "flex",
    alignItems: "center",
    gap: "4px",
    margin: "0 12px 12px",
    padding: "4px 4px 4px 14px",
    borderRadius: "999px",
    background: "var(--md-sys-color-surface-container-high)",
    boxShadow: "inset 0 0 0 1.5px transparent, 0 -10px 16px -6px " + CARD_BG,
    transition: "box-shadow 0.15s",
    _focusWithin: { boxShadow: "inset 0 0 0 1.5px var(--md-sys-color-primary), 0 -10px 16px -6px " + CARD_BG },
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "32px",
      border: "none",
      outline: "none",
      background: "transparent",
      font: "inherit",
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface)",
      "&::placeholder": { color: "var(--md-sys-color-on-surface-variant)", opacity: 0.7 },
    },
    "& button": {
      display: "grid",
      placeItems: "center",
      width: "32px",
      height: "32px",
      flexShrink: 0,
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      transition: "opacity 0.15s, transform 0.15s",
      _hover: { transform: "scale(1.05)" },
      _disabled: { opacity: 0.35, cursor: "default", transform: "none" },
    },
  },
});

const PrivateStrip = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    height: "34px",
    fontSize: "13px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
  },
});

const PrivateNote = styled("div", {
  base: {
    padding: "12px 14px",
    borderRadius: "12px",
    fontSize: "13px",
    lineHeight: 1.45,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
  },
});

const VoiceRow = styled("a", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 12px",
    borderRadius: "12px",
    textDecoration: "none",
    color: "#10b981",
    background: "color-mix(in srgb, #10b981 10%, var(--md-sys-color-surface-container))",
    transition: "background var(--transitions-fast)",
    "&:hover": { background: "color-mix(in srgb, #10b981 16%, var(--md-sys-color-surface-container))" },
    "& .where": { display: "flex", flexDirection: "column", minWidth: 0, flex: 1 },
    "& .label": { fontSize: "11px", fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase" },
    "& .name": {
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    },
    "& .join": {
      flexShrink: 0,
      padding: "5px 12px",
      borderRadius: "999px",
      fontSize: "12px",
      fontWeight: 700,
      color: "white",
      background: "#10b981",
    },
  },
});
