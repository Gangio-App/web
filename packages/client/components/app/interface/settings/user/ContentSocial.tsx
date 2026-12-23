import { Trans, useLingui } from "@lingui-solid/solid/macro";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { Column } from "@revolt/ui";

import { Choice, SettingsCard, SettingsRow, Toggle } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

import { usePrivacyPrefs } from "./DataPrivacy";

type DMVisibility = "Everyone" | "Friends";
type SpamFilter = "non_friends" | "off";

/**
 * Messaging permissions: who can reach you, spam filter, friend requests
 */
export function ContentSocial() {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const { pop } = useModals();
  const { prefs, set, saving } = usePrivacyPrefs();

  const blocked = () => client().users.toList().filter((u) => u.relationship === "Blocked").length;

  return (
    <Column gap="lg">
      <SettingsSection
        id="dms"
        title={<Trans>Direct messages</Trans>}
        description={<Trans>Decide who can slide into your DMs.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="forum"
            tone="blue"
            title={<Trans>Who can message me</Trans>}
            below={
              <Choice<DMVisibility>
                value={prefs()?.dms_friends_only ? "Friends" : "Everyone"}
                disabled={!prefs() || saving()}
                onChange={(v) => set({ dms_friends_only: v === "Friends" })}
                options={[
                  { value: "Everyone", label: t`Everyone`, icon: "public", hint: t`People you share a server with` },
                  { value: "Friends", label: t`Friends only`, icon: "group", hint: t`Nobody else can start a DM` },
                ]}
              />
            }
          />
          <SettingsRow
            icon="mark_email_unread"
            tone="amber"
            title={<Trans>Message requests</Trans>}
            description={
              <Trans>
                DMs from people you're not friends with wait in Message requests until you accept them, so they don't
                land in your main list.
              </Trans>
            }
            control={
              <Toggle
                label={t`Message requests`}
                checked={prefs()?.message_requests ?? true}
                disabled={!prefs() || saving()}
                onChange={(v) => set({ message_requests: v })}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="spam"
        title={<Trans>Spam filters</Trans>}
        description={<Trans>Catch scam links and spam bots before they reach you.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="report"
            tone="red"
            title={<Trans>Filter suspected spam</Trans>}
            description={
              <Trans>
                Messages from brand new accounts, with suspicious links, or from people messaging lots of strangers go to
                the Spam folder in Message requests. You won't be notified about them.
              </Trans>
            }
            below={
              <Choice<SpamFilter>
                value={prefs()?.spam_filter === "off" ? "off" : "non_friends"}
                disabled={!prefs() || saving()}
                onChange={(v) => set({ spam_filter: v })}
                options={[
                  {
                    value: "non_friends",
                    label: t`Filter messages from non-friends`,
                    icon: "shield",
                    hint: t`Recommended`,
                  },
                  { value: "off", label: t`Don't filter spam`, icon: "remove_moderator" },
                ]}
              />
            }
          />
          <SettingsRow
            icon="folder_special"
            title={<Trans>Spam folder</Trans>}
            description={<Trans>Review what got filtered, or report it so our team can act on it.</Trans>}
            chevron
            onClick={() => {
              pop();
              navigate("/message-requests");
            }}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="friends"
        title={<Trans>Friend requests</Trans>}
        description={<Trans>Control who can send you friend requests.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="public"
            tone="blue"
            title={<Trans>Everyone</Trans>}
            description={<Trans>Anyone who knows your username.</Trans>}
            control={
              <Toggle
                label={t`Everyone`}
                checked={prefs()?.fr_everyone ?? true}
                disabled={!prefs() || saving()}
                onChange={(v) => set({ fr_everyone: v })}
              />
            }
          />
          <SettingsRow
            icon="diversity_3"
            tone="purple"
            title={<Trans>Friends of friends</Trans>}
            description={<Trans>People who share at least one friend with you.</Trans>}
            control={
              <Toggle
                label={t`Friends of friends`}
                checked={(prefs()?.fr_everyone ?? true) || (prefs()?.fr_friends_of_friends ?? true)}
                disabled={!prefs() || saving() || (prefs()?.fr_everyone ?? true)}
                onChange={(v) => set({ fr_friends_of_friends: v })}
              />
            }
          />
          <SettingsRow
            icon="dns"
            tone="green"
            title={<Trans>Server members</Trans>}
            description={<Trans>People you share a server with.</Trans>}
            control={
              <Toggle
                label={t`Server members`}
                checked={(prefs()?.fr_everyone ?? true) || (prefs()?.fr_server_members ?? true)}
                disabled={!prefs() || saving() || (prefs()?.fr_everyone ?? true)}
                onChange={(v) => set({ fr_server_members: v })}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="joining" title={<Trans>Joining servers</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="waving_hand"
            title={<Trans>Welcome screens</Trans>}
            description={<Trans>Show a server's welcome screen once, the first time you open it.</Trans>}
            control={
              <Toggle
                label={t`Welcome screens`}
                checked={prefs()?.welcome_screens ?? true}
                disabled={!prefs() || saving()}
                onChange={(v) => set({ welcome_screens: v })}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="people"
        title={<Trans>Ignore & block</Trans>}
        description={<Trans>Manage friends and the people you've blocked.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="group"
            title={<Trans>Friends</Trans>}
            description={<Trans>See your friends, pending requests and who's active now.</Trans>}
            chevron
            onClick={() => {
              pop();
              navigate("/friends");
            }}
          />
          <SettingsRow
            icon="block"
            tone="red"
            title={<Trans>Blocked people</Trans>}
            description={(() => {
              const count = blocked();
              return count === 1 ? t`You've blocked 1 person.` : t`You've blocked ${count} people.`;
            })()}
            chevron
            onClick={() => {
              pop();
              navigate("/friends");
            }}
          />
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}
