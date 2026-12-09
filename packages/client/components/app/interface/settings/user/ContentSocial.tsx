import { Trans, useLingui } from "@lingui-solid/solid/macro";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { Column } from "@revolt/ui";

import { Choice, SettingsCard, SettingsRow, Toggle } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

import { usePrivacyPrefs, useProfileField } from "./DataPrivacy";

type DMVisibility = "Everyone" | "Friends";

/**
 * Content & Social: who can reach you
 */
export function ContentSocial() {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const { pop } = useModals();
  const { prefs, set, saving } = usePrivacyPrefs();
  const dms = useProfileField<DMVisibility>("direct_message_visibility", "Everyone");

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
                value={dms.value()}
                disabled={dms.busy()}
                onChange={dms.update}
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
        id="people"
        title={<Trans>People</Trans>}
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
