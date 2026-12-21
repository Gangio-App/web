import { Match, Show, Switch, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { inviteBgURL } from "@revolt/common/lib/gangio";
import { CONFIGURATION } from "@revolt/common";
import { useNavigate } from "@revolt/routing";
import { CircularProgress } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

interface InviteFile {
  _id: string;
}

interface InviteData {
  type: "Server" | "Group";
  code: string;
  server_id?: string;
  server_name?: string;
  server_icon?: InviteFile;
  server_banner?: InviteFile;
  server_flags?: number;
  channel_name: string;
  user_name: string;
  user_avatar?: InviteFile;
  member_count?: number;
}

const media = (tag: string, file?: InviteFile) =>
  file ? `${CONFIGURATION.DEFAULT_MEDIA_URL}/${tag}/${file._id}` : undefined;

/**
 * Invite preview for people who aren't logged in yet:
 * shows the server and sends them to sign up / log in, then back here.
 */
export function PublicInvite(props: { code: string }) {
  const { t } = useLingui();
  const navigate = useNavigate();

  const [invite] = createResource(
    () => props.code,
    async (code) => {
      const res = await fetch(
        `${CONFIGURATION.DEFAULT_API_URL}/invites/${encodeURIComponent(code)}`,
      );
      if (!res.ok) throw new Error("invalid");
      return (await res.json()) as InviteData;
    },
  );

  const name = () => invite()?.server_name ?? invite()?.channel_name ?? "";
  const icon = () => media("icons", invite()?.server_icon);
  const banner = () => {
    const server = invite()?.server_id;
    const fallback = media("banners", invite()?.server_banner);
    return [server && /^[A-Z0-9]{26}$/.test(server) && inviteBgURL(server), fallback]
      .filter(Boolean).map(url => 'url("' + url + '")').join(", ");
  };
  const initials = () =>
    name()
      .split(/\s+/)
      .map((w) => w[0])
      .join("")
      .slice(0, 3)
      .toUpperCase();

  const invitedBy = () => {
    const user = invite()?.user_name ?? "";
    return t`${user} invited you to join`;
  };
  const members = () => {
    const count = invite()?.member_count ?? 0;
    return t`${count} members`;
  };

  return (
    <Page>
      <Show when={banner()}>
        <div class="banner" style={{ "background-image": banner() }} />
      </Show>

      <a class="brand" href="/" rel="external">
        <img src="/gangio-wordmark.svg" alt="Gangio" />
      </a>

      <Card>
        <Switch>
          <Match when={invite.loading}>
            <div class="center">
              <CircularProgress />
            </div>
          </Match>

          <Match when={invite.error || !invite()}>
            <div class="icon broken">
              <Symbol size={36}>link_off</Symbol>
            </div>
            <h1>
              <Trans>This invite doesn't work</Trans>
            </h1>
            <p class="lead">
              <Trans>It may have expired, or the link was mistyped. Ask for a new one.</Trans>
            </p>
            <button class="primary" type="button" onClick={() => navigate("/")}>
              <Trans>Go to Gangio</Trans>
            </button>
          </Match>

          <Match when={invite()}>
            <Show
              when={icon()}
              fallback={<div class="icon">{initials()}</div>}
            >
              <img class="icon" src={icon()} alt="" />
            </Show>

            <p class="by">{invitedBy()}</p>
            <h1>
              {name()}
              <Show when={(invite()!.server_flags ?? 0) & 3}>
                <Symbol size={22}>verified</Symbol>
              </Show>
            </h1>

            <div class="meta">
              <Show when={invite()!.member_count}>
                <span>
                  <i class="dot" />
                  {members()}
                </span>
              </Show>
              <span>
                <Symbol size={16}>tag</Symbol>
                {invite()!.channel_name}
              </span>
            </div>

            <button
              class="primary"
              type="button"
              onClick={() => navigate("/login/create")}
            >
              <Trans>Create an account to join</Trans>
            </button>
            <button
              class="ghost"
              type="button"
              onClick={() => navigate("/login/auth")}
            >
              <Trans>I already have an account</Trans>
            </button>
            <p class="note">
              <Trans>You'll come right back to this invite after signing in.</Trans>
            </p>
          </Match>
        </Switch>
      </Card>
    </Page>
  );
}

const Page = styled("div", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    minHeight: "100%",
    flexGrow: 1,
    padding: "24px",
    overflow: "hidden",
    background: "var(--md-sys-color-surface)",
    "& .banner": {
      position: "absolute",
      inset: 0,
      backgroundSize: "cover",
      backgroundPosition: "center",
      opacity: 0.74,
    },
    "& .brand": {
      position: "absolute",
      top: "24px",
      left: "28px",
      height: "28px",
    },
    "& .brand img": { height: "28px", filter: "brightness(0) invert(1) drop-shadow(0 1px 5px #0006)" },
  },
});

const Card = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    width: "min(420px, 100%)",
    padding: "32px 28px 24px",
    borderRadius: "18px",
    textAlign: "center",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
    boxShadow:
      "0 24px 64px rgba(0, 0, 0, 0.45), 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
    animation: "gangioPopIn 0.38s cubic-bezier(.22,1,.36,1) both",

    "& .center": { display: "grid", placeItems: "center", padding: "48px" },
    "& .icon": {
      display: "grid",
      placeItems: "center",
      width: "84px",
      height: "84px",
      marginBottom: "16px",
      borderRadius: "26px",
      objectFit: "cover",
      fontSize: "26px",
      fontWeight: 800,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .icon.broken": {
      borderRadius: "50%",
      color: "var(--md-sys-color-error)",
      background: "color-mix(in srgb, var(--md-sys-color-error) 14%, transparent)",
    },
    "& .by": {
      margin: 0,
      fontSize: "14px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& h1": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      margin: "4px 0 10px",
      fontSize: "26px",
      fontWeight: 900,
      letterSpacing: "-0.02em",
      lineHeight: 1.15,
    },
    "& h1 > :last-child:not(:first-child)": {
      color: "var(--md-sys-color-primary)",
    },
    "& .lead": {
      margin: "0 0 20px",
      fontSize: "14px",
      lineHeight: 1.5,
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .meta": {
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: "8px",
      marginBottom: "22px",
    },
    "& .meta span": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "5px 12px",
      borderRadius: "999px",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .dot": {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: "#10b981",
    },
    "& button": {
      width: "100%",
      height: "46px",
      border: "none",
      borderRadius: "14px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 800,
    },
    "& .primary": {
      color: "var(--md-sys-color-on-primary)",
      background: "var(--md-sys-color-primary)",
      _hover: { filter: "brightness(1.08)" },
    },
    "& .ghost": {
      marginTop: "8px",
      color: "var(--md-sys-color-on-surface)",
      background: "transparent",
      _hover: {
        background:
          "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      },
    },
    "& .note": {
      margin: "14px 0 0",
      fontSize: "12.5px",
      color: "var(--md-sys-color-on-surface-variant)",
    },
  },
});
