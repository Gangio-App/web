import { Show } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { PublicChannelInvite } from "stoat.js";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Column } from "@revolt/ui";
import { useNavigate } from "@solidjs/router";

import { SettingsCard, SettingsRow } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

const OFFICIAL_SERVER_ID = "01M9AM86F4VSJHW1QYPPWW9HB9";

/**
 * Feedback: where to suggest, report and talk to us
 */
export function Feedback() {
  const { openModal, pop } = useModals();
  const navigate = useNavigate();
  const client = useClient();

  const inOfficial = () => client()!.servers.get(OFFICIAL_SERVER_ID) !== undefined;

  async function official() {
    if (inOfficial()) {
      navigate(`/server/${OFFICIAL_SERVER_ID}`);
      pop();
      return;
    }
    // the invite is set in the admin panel (Onboarding)
    const code = await fetch("/api/news/public/onboarding")
      .then((r) => r.json())
      .then((d: { invite?: string | null }) => d.invite || "gangio")
      .catch(() => "gangio");
    const invite = await client().api.get(`/invites/${code}`);
    openModal({ type: "invite", invite: PublicChannelInvite.from(client(), invite) });
  }

  const open = (url: string) => window.open(url, "_blank");

  return (
    <Column gap="lg">
      <SettingsSection
        id="talk"
        title={<Trans>Talk to us</Trans>}
        description={<Trans>The fastest way to reach the team.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="groups_3"
            title={
              <Show when={inOfficial()} fallback={<Trans>Join the Gangio Official Server</Trans>}>
                <Trans>Go to the Gangio Official Server</Trans>
              </Show>
            }
            description={<Trans>Report issues and discuss improvements with us directly.</Trans>}
            chevron
            onClick={() => void official()}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="github" title={<Trans>On GitHub</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="lightbulb"
            title={<Trans>Suggest a feature</Trans>}
            description={<Trans>Share ideas in GitHub discussions.</Trans>}
            chevron
            onClick={() => open("https://github.com/orgs/Gangio-App/discussions/categories/feature-suggestions")}
          />
          <SettingsRow
            icon="forum"
            title={<Trans>Give feedback</Trans>}
            description={<Trans>Tell us what works and what doesn't.</Trans>}
            chevron
            onClick={() => open("https://github.com/orgs/Gangio-App/discussions/categories/feedbacks")}
          />
          <SettingsRow
            icon="bug_report"
            title={<Trans>Bug tracker</Trans>}
            description={<Trans>See known bugs or report a new one.</Trans>}
            chevron
            onClick={() => open("https://github.com/Gangio-App/app/issues")}
          />
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}
