import { History, useCases } from "./HealthHistory";
import { For, Show, createResource, createSignal } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { ageOf } from "@revolt/auth/src/flows/AuthUI";
import { useClient } from "@revolt/client";
import { birthdayStatus } from "@revolt/common/lib/gangio";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui";
import { accountAction } from "@revolt/ui/components/floating/AccountNotice";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { SettingsCard, SettingsRow } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";
import "./accountHealth.css";

export function AccountHealth() {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const [expanded, setExpanded] = createSignal(false);
  const [age, { refetch }] = createResource(
    () => state.auth.getSession()?.token,
    async token => {
      try {
        const { dob, set, underage } = await birthdayStatus(token);
        if (!set || !dob) return "missing";
        const years = ageOf(dob);
        if (!Number.isFinite(years)) return "missing";
        return underage || years < 13 ? "underage" : years >= 18 ? "adult" : "teen";
      } catch {
        return "error";
      }
    },
  );
  const group = () => age.loading ? t`Loading…`
    : age() === "adult" ? t`Adult (18+)`
    : age() === "teen" ? t`Teen (13–17)`
    : age() === "underage" ? t`Under 13`
    : age() === "missing" ? t`Not set` : t`Unavailable`;
  const cases = useCases();
  const action = () => accountAction(client().user!.flags);
  const rank = () => action() ? 4 : cases.rank();
  const status = () => action() === "deleted" ? t`Deleted`
    : action() === "banned" ? t`Banned`
    : action() === "suspended" ? t`Suspended` : cases.data() ? levels()[rank()] : cases.data.loading ? t`Loading…` : t`Unavailable`;
  const levels = () => [t`All good`, t`Limited`, t`Very limited`, t`At risk`, t`Suspended`];

  return (
    <SettingsSection id="health" title={t`Account health`}>
      <SettingsCard>
        <SettingsRow icon="person" tone="blue" title={t`Age group`}
          description={t`Based on your birthday. Only you can see your age group here.`}
          control={<Show when={age() === "error" && !age.loading} fallback={<strong>{group()}</strong>}>
            <button type="button" class="health-retry" onClick={() => void refetch()}>{t`Try again`}</button>
          </Show>}
        />
        <div class="account-health" data-restricted={!!rank()}>
          <button type="button" aria-expanded={expanded()} onClick={() => setExpanded(v => !v)}>
            <span class="health-icon"><Symbol size={21}>{rank() ? "block" : "check_circle"}</Symbol></span>
            <span class="health-label">
              <strong>{t`Account standing`}</strong>
              <small>{!cases.data() && !action() ? status() : rank() ? t`Your account has a platform restriction.` : t`No active platform restrictions.`}</small>
            </span>
            <strong>{status()}</strong>
            <Symbol size={20}>{expanded() ? "expand_less" : "chevron_right"}</Symbol>
          </button>
          <Show when={expanded()}>
            <div class="health-detail">
              <div class="health-summary">
                <Avatar src={client().user!.animatedAvatarURL} size={52} />
                <div>
                  <strong>{client().user!.username} · <span>{status()}</span></strong>
                  <p>{t`This reflects your Gangio account. Individual server bans and timeouts are separate.`}</p>
                </div>
              </div>
              <Show when={cases.data() && action() !== "deleted" && action() !== "banned"}>
                <ol aria-label={t`Account standing`}>
                  <For each={levels()}>{(level, i) =>
                    <li aria-current={i() === rank() ? "step" : undefined}>
                      <span>{i() === rank() && <Symbol size={16}>{action() ? "block" : "check"}</Symbol>}</span>
                      {level}
                    </li>
                  }</For>
                </ol>
              </Show>
              <History cases={cases} />
              <a href="/terms" target="_blank" rel="noopener noreferrer">{t`Terms of Service`}</a>
              {" · "}
              <a href="/guidelines" target="_blank" rel="noopener noreferrer">{t`Community Guidelines`}</a>
            </div>
          </Show>
        </div>
      </SettingsCard>
    </SettingsSection>
  );
}
