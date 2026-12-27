import { Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";

import { useClient } from "@revolt/client";
import { PrivacyPrefs, fetchPrefs, savePrefs } from "@revolt/common/lib/gangio";
import { setShareGame, setShareRoblox, shareGameEnabled, shareRobloxEnabled } from "@revolt/common/lib/shareGame";
import { useState } from "@revolt/state";
import { Column } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useSettingsNavigation } from "../Settings";
import { Callout, Choice, RowButton, SettingsCard, SettingsRow, Toggle } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

type BioVisibility = "Everyone" | "Friends" | "Nobody";

/** Shared by Data & Privacy and Content & Social */
export function usePrivacyPrefs() {
  const state = useState();
  const token = () => state.auth.getSession()?.token;
  const [prefs, { mutate }] = createResource(() => fetchPrefs(token()).catch(() => undefined));
  const [saving, setSaving] = createSignal(false);

  async function set(patch: Partial<PrivacyPrefs>) {
    const prev = prefs();
    if (!prev) return;
    mutate({ ...prev, ...patch });
    setSaving(true);
    try {
      mutate(await savePrefs(token(), patch));
    } catch {
      mutate(prev);
    } finally {
      setSaving(false);
    }
  }

  return { prefs, set, saving };
}

/** Read a field from the profile once, patch it on change */
export function useProfileField<T extends string>(field: string, fallback: T) {
  const client = useClient();
  const [value, setValue] = createSignal<T>(fallback);
  const [busy, setBusy] = createSignal(false);

  client()
    .api.get("/users/@me/profile")
    .then((p) => {
      const v = (p as Record<string, unknown>)?.[field];
      if (typeof v === "string") setValue(() => v as T);
    })
    .catch(() => void 0);

  async function update(next: T) {
    if (busy() || next === value()) return;
    const prev = value();
    setValue(() => next);
    setBusy(true);
    try {
      await client().api.patch("/users/@me", { profile: { [field]: next } } as never);
    } catch {
      setValue(() => prev);
    } finally {
      setBusy(false);
    }
  }

  return { value, update, busy };
}

/**
 * Data & Privacy
 */
export default function DataPrivacy() {
  const { t } = useLingui();
  const state = useState();
  const { navigate } = useSettingsNavigation();
  const { prefs, set, saving } = usePrivacyPrefs();

  const streamerMode = () => !!state.settings.getValue("privacy:streamer_mode");

  return (
    <Column gap="lg">
      <SettingsSection
        id="how"
        title={<Trans>How Gangio uses your data</Trans>}
        description={<Trans>Straight answers about what we keep and why.</Trans>}
      >
        <Callout>
          <Symbol size={24}>verified_user</Symbol>
          <div>
            <strong>
              <Trans>No ads. We don't sell your data.</Trans>
            </strong>
            <Trans>
              We keep what Gangio needs to work: your account, the servers you're in, and your messages so you and
              your friends can read them. Gang Coins and quests use how much you chat and hang out in voice, never
              what you say.
            </Trans>
          </div>
        </Callout>
        <SettingsCard>
          <SettingsRow
            icon="database"
            tone="blue"
            title={<Trans>Use data to make Gangio work</Trans>}
            description={
              <Trans>
                Needed for the basics like messages, servers and calls. You can stop this by deleting your account.
              </Trans>
            }
            control={<RowButton onClick={() => navigate("account")}>{t`Manage account`}</RowButton>}
          />
          <SettingsRow
            icon="sensors"
            title={<Trans>Share my activity</Trans>}
            description={
              <Trans>
                Show what you're watching or streaming, like "Watching YouTube", and appear in your friends' Active now.
              </Trans>
            }
            control={
              <Toggle
                label={t`Share my activity`}
                checked={prefs()?.share_activity ?? true}
                disabled={!prefs() || saving()}
                onChange={(v) => set({ share_activity: v })}
              />
            }
          />
          <Show
            when={window.gangioGames}
            fallback={
              <SettingsRow
                icon="sports_esports"
                title={<Trans>Games on your computer</Trans>}
                description={
                  <Trans>
                    Only the desktop app detects the games you run. Choose what it shows there, or turn off "Share my
                    activity" to hide it everywhere.
                  </Trans>
                }
              />
            }
          >
            <SettingsRow
              icon="sports_esports"
              title={<Trans>Show the game I'm playing</Trans>}
              description={<Trans>Shows games running on this computer as your activity.</Trans>}
              control={
                <Toggle
                  label={t`Show the game I'm playing`}
                  checked={shareGameEnabled()}
                  disabled={prefs()?.share_activity === false}
                  onChange={setShareGame}
                />
              }
            />
            <Show when={window.gangioGames?.enableDetail}>
              <SettingsRow
                icon="stadia_controller"
                title={<Trans>Show which Roblox game I'm in</Trans>}
                description={
                  <Trans>
                    Shows the name, like "Roblox: Adopt Me!". It's read from Roblox's log on this computer, no Roblox
                    account needed. Off shows only "Roblox".
                  </Trans>
                }
                control={
                  <Toggle
                    label={t`Show which Roblox game I'm in`}
                    checked={shareRobloxEnabled()}
                    disabled={prefs()?.share_activity === false || !shareGameEnabled()}
                    onChange={setShareRoblox}
                  />
                }
              />
            </Show>
          </Show>
          <SettingsRow
            icon="link"
            tone="purple"
            title={<Trans>Connected accounts</Trans>}
            description={<Trans>Spotify and Steam show what you listen to and play. Connect or remove them in Integrations.</Trans>}
            chevron
            onClick={() => navigate("integrations")}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="profile"
        title={<Trans>Profile privacy</Trans>}
        description={
          <Trans>
            A private profile hides your bio, banner, badges, activity and wishlist from people outside your audience.
          </Trans>
        }
      >
        <SettingsCard>
          <SettingsRow
            icon="badge"
            tone="purple"
            title={<Trans>Who can see my full profile</Trans>}
            below={
              <Choice<BioVisibility>
                value={prefs()?.profile_visibility ?? "Everyone"}
                disabled={!prefs() || saving()}
                onChange={(v) => set({ profile_visibility: v })}
                options={[
                  { value: "Everyone", label: t`Everyone`, icon: "public" },
                  { value: "Friends", label: t`Friends`, icon: "group" },
                  { value: "Nobody", label: t`Only me`, icon: "lock" },
                ]}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection
        id="streamer"
        title={<Trans>Streamer mode</Trans>}
        description={<Trans>Going live? Hide things you don't want on stream.</Trans>}
      >
        <SettingsCard>
          <SettingsRow
            icon="live_tv"
            tone="red"
            title={<Trans>Enable streamer mode</Trans>}
            description={<Trans>Hides personal information like your email and turns off some popups while you stream.</Trans>}
            control={
              <Toggle
                label={t`Enable streamer mode`}
                checked={streamerMode()}
                onChange={(v) => state.settings.setValue("privacy:streamer_mode", v)}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="data" title={<Trans>Your data</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="download"
            tone="green"
            title={<Trans>Request my data</Trans>}
            description={<Trans>Get a copy of the personal data on your account.</Trans>}
            control={
              <RowButton onClick={() => window.open("https://gangio.pro/privacy", "_blank", "noopener")}>
                {t`Request data`}
              </RowButton>
            }
          />
          <SettingsRow
            icon="policy"
            tone="blue"
            title={<Trans>Privacy Policy</Trans>}
            description={<Trans>How we collect and use information.</Trans>}
            chevron
            onClick={() => window.open("https://gangio.pro/privacy", "_blank", "noopener")}
          />
          <SettingsRow
            icon="gavel"
            tone="amber"
            title={<Trans>Terms of Service</Trans>}
            description={<Trans>The rules for using Gangio.</Trans>}
            chevron
            onClick={() => window.open("https://gangio.pro/terms", "_blank", "noopener")}
          />
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}
