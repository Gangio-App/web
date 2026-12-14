import { For, Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { VibeEmojis, VibeText } from "@revolt/app/interface/vibes/VibeEmojis";
import { vibeOf } from "@revolt/common/lib/vibes";
import { useUsers } from "@revolt/markdown/users";
import { Avatar, typography } from "@revolt/ui/components/design";
import { OverflowingText } from "@revolt/ui/components/utils";

interface Props {
  /**
   * Users who are typing
   */
  users: (User | undefined)[];

  /**
   * Own user ID
   */
  ownId: string;
}

/**
 * Display typing user information
 */
export function TypingIndicator(props: Props) {
  /**
   * Generate list of user IDs
   * @returns User IDs
   */
  const userIds = () =>
    (
      props.users.filter(
        (user) =>
          typeof user !== "undefined" &&
          user.id !== props.ownId &&
          user.relationship !== "Blocked",
      ) as User[]
    )
      .sort((a, b) => a!.id.toUpperCase().localeCompare(b!.id.toUpperCase()))
      .map((user) => user.id);

  const users = useUsers(userIds, true);

  /** One person typing with a Typing Vibe: show theirs instead of the default */
  const vibe = () => {
    const ids = userIds();
    if (ids.length !== 1) return undefined;
    const v = vibeOf(ids[0]);
    return v && v.emojis.length ? v : undefined;
  };

  return (
    <Switch fallback={<Bar />}>
      <Match when={users().length}>
        <Bar>
          <Show
            when={vibe()}
            fallback={
          <Avatars>
            <For each={users()}>
              {(user, index) => (
                <Avatar
                  src={user!.avatar}
                  size={15}
                  holepunch={
                    index() + 1 < users().length ? "overlap-subtle" : "none"
                  }
                />
              )}
            </For>
          </Avatars>
            }
          >
            {(v) => <VibeEmojis vibe={v()} size={16} />}
          </Show>
          <OverflowingText class={typography({ class: "body", size: "small" })}>
            <Switch fallback={<Trans>Several people are typing…</Trans>}>
              <Match when={vibe()}>
                <strong>{users()[0]!.username}</strong> <VibeText vibe={vibe()!} />
              </Match>
              <Match when={users().length === 1}>
                <Trans>{users()[0]!.username} is typing…</Trans>
              </Match>
              <Match when={users().length < 5}>
                <Trans>
                  {users()
                    .slice(0, -1)
                    .map((user) => user!.username)
                    .join(", ")}{" "}
                  and {users().slice(-1)[0]!.username} are typing…
                </Trans>
              </Match>
            </Switch>
          </OverflowingText>
        </Bar>
      </Match>
    </Switch>
  );
}

/**
 * Avatar alignment
 */
const Avatars = styled("div", {
  base: {
    display: "flex",
    flexShrink: 0,
    height: "fit-content",

    "& :not(:first-child)": {
      marginInlineStart: "-6px",
    },
  },
});

/**
 * Styles for the typing indicator
 */
const Bar = styled("div", {
  base: {
    width: "100%",
    minHeight: "26px",

    padding: "0 var(--gap-lg)",
    borderRadius: "var(--borderRadius-lg)",

    display: "flex",
    gap: "var(--gap-md)",

    userSelect: "none",
    alignItems: "center",
    flexDirection: "row",

    color: "var(--md-sys-color-on-surface)",
  },
});
