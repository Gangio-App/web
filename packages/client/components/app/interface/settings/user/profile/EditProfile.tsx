import { For, JSX } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Avatar, CategoryButton, iconSize } from "@revolt/ui";

import MdGroups from "@material-design-icons/svg/outlined/groups.svg?component-solid";

import { TypingVibeSettings } from "@revolt/app/interface/vibes/TypingVibeSettings";

import { AvatarFrameSettings } from "./AvatarFrameSettings";
import { NameStyleSettings } from "./NameStyleSettings";
import { UserProfileEditor } from "./UserProfileEditor";

/**
 * Edit profile: the editable profile card, then decoration and per-server options
 */
export function EditProfile() {
  const client = useClient();
  const { openModal } = useModals();

  return (
    <Page>
      <UserProfileEditor user={client().user!} />

      <Group title={<Trans>Avatar Frame</Trans>}>
        <AvatarFrameSettings />
      </Group>

      <Group title={<Trans>Name style</Trans>}>
        <NameStyleSettings />
      </Group>

      <Group title={<Trans>Typing Vibe</Trans>}>
        <div id="typing-vibe">
          <TypingVibeSettings />
        </div>
      </Group>

      <Group title={<Trans>Server profiles</Trans>}>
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
      </Group>
    </Page>
  );
}

function Group(props: { title: JSX.Element; children: JSX.Element }) {
  return (
    <section>
      <Heading>{props.title}</Heading>
      {props.children}
    </section>
  );
}

const Page = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "28px", paddingBottom: "24px" },
});

const Heading = styled("h3", {
  base: {
    margin: "0 0 10px",
    fontSize: "12px",
    fontWeight: 800,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
    color: "var(--md-sys-color-on-surface-variant)",
  },
});
