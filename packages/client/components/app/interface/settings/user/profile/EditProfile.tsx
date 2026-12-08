import { For, JSX, Show } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { createOwnProfileResource } from "@revolt/client/resources";
import { useModals } from "@revolt/modal";
import { Avatar, CategoryButton, iconSize } from "@revolt/ui";

import MdGroups from "@material-design-icons/svg/outlined/groups.svg?component-solid";

import { UserSummary } from "../account/index";

import { AvatarFrameSettings } from "./AvatarFrameSettings";
import { UserProfileEditor } from "./UserProfileEditor";

/**
 * Edit profile: preview first, then the basics, then decoration,
 * then advanced per-server options.
 */
export function EditProfile() {
  const client = useClient();
  const { openModal } = useModals();
  const profile = createOwnProfileResource();

  return (
    <Page>
      <Section
        title={<Trans>Preview</Trans>}
        hint={<Trans>This is how other people see you.</Trans>}
      >
        <UserSummary
          user={client().user!}
          bannerUrl={profile.data?.animatedBannerURL}
        />
        <Show when={profile.data?.content}>
          <Bio>{profile.data!.content}</Bio>
        </Show>
      </Section>

      <Section
        step={1}
        title={<Trans>Your profile</Trans>}
        hint={<Trans>Profile picture, banner, display name and bio.</Trans>}
      >
        <UserProfileEditor user={client().user!} />
      </Section>

      <Section
        step={2}
        title={<Trans>Avatar Frame</Trans>}
        hint={<Trans>A frame around your avatar in chat, DMs, member lists and your profile.</Trans>}
      >
        <AvatarFrameSettings />
      </Section>

      <Section
        step={3}
        title={<Trans>Server profiles</Trans>}
        hint={<Trans>Optional: use a different name or picture in a specific server.</Trans>}
      >
        <CategoryButton.Group>
          <CategoryButton.Collapse
            icon={<MdGroups {...iconSize(22)} />}
            title={<Trans>Server Identities</Trans>}
            description={<Trans>Change your profile per-server</Trans>}
            scrollable
          >
            <For each={client().servers.toList()}>
              {(server) => (
                <CategoryButton
                  icon={
                    <Avatar
                      src={server.animatedIconURL}
                      size={24}
                      fallback={server.name}
                    />
                  }
                  onClick={() =>
                    openModal({
                      type: "server_identity",
                      member: server.member!,
                    })
                  }
                >
                  {server.name}
                </CategoryButton>
              )}
            </For>
          </CategoryButton.Collapse>
        </CategoryButton.Group>
      </Section>
    </Page>
  );
}

/**
 * A titled settings card
 */
function Section(props: {
  step?: number;
  title: JSX.Element;
  hint: JSX.Element;
  children: JSX.Element;
}) {
  return (
    <Card>
      <CardHead>
        <Show when={props.step}>
          <Step>{props.step}</Step>
        </Show>
        <div>
          <CardTitle>{props.title}</CardTitle>
          <CardHint>{props.hint}</CardHint>
        </div>
      </CardHead>
      {props.children}
    </Card>
  );
}

const Page = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "20px", paddingBottom: "24px" },
});

const Card = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "20px",
    borderRadius: "20px",
    background: "var(--md-sys-color-surface-container-low)",
    border: "1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 40%, transparent)",
  },
});

const CardHead = styled("div", {
  base: { display: "flex", alignItems: "flex-start", gap: "12px" },
});

const Step = styled("span", {
  base: {
    flexShrink: 0,
    width: "26px",
    height: "26px",
    marginTop: "1px",
    display: "grid",
    placeItems: "center",
    borderRadius: "999px",
    fontSize: "13px",
    fontWeight: 800,
    color: "#fff",
    background: "#7c5cff",
  },
});

const CardTitle = styled("h2", {
  base: { margin: 0, fontSize: "18px", fontWeight: 800, letterSpacing: "-0.01em", color: "var(--md-sys-color-on-surface)" },
});

const CardHint = styled("p", {
  base: { margin: "2px 0 0", fontSize: "13px", color: "var(--md-sys-color-on-surface-variant)" },
});

const Bio = styled("p", {
  base: {
    margin: 0,
    padding: "12px 14px",
    borderRadius: "14px",
    fontSize: "14px",
    lineHeight: 1.5,
    whiteSpace: "pre-wrap",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container)",
  },
});
