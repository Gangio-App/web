import { overlayEnabled, toggleOverlay } from "../../../../common/lib/voiceOverlay";
import { setShareGame, shareGameEnabled } from "../../../../common/lib/shareGame";
import { Match, Show, Switch, createSignal, onMount } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";

import { Column } from "@revolt/ui";

import { appUpdate, applyUpdate, canCheckForUpdates, checkForAppUpdate } from "../../../../../src/updates";
import { RowButton, SettingsCard, SettingsRow, Toggle } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

declare type DesktopConfig = {
  firstLaunch: boolean;
  customFrame: boolean;
  minimiseToTray: boolean;
  startMinimisedToTray: boolean;
  spellchecker: boolean;
  hardwareAcceleration: boolean;
  discordRpc: boolean;
  windowState: {
    isMaximised: boolean;
  };
};

declare global {
  interface Window {
    native: {
      versions: {
        node(): string;
        chrome(): string;
        electron(): string;
        desktop(): string;
      };
      minimise(): void;
      maximise(): void;
      close(): void;
      /** taskbar or dock number, -1 for a dot; missing in very old versions */
      setBadgeCount?(count: number): void;
    };

    desktopConfig: {
      get(): DesktopConfig;
      set(config: Partial<DesktopConfig>): void;
      getAutostart(): Promise<boolean>;
      setAutostart(value: boolean): Promise<boolean>;
    };
  }
}

/**
 * Desktop app settings; every change applies straight away
 */
export default function Native() {
  const [autostart, setAutostart] = createSignal(false);
  const [asked, setAsked] = createSignal(false);
  const [config, setConfig] = createSignal(window.desktopConfig.get());

  function set(config: Partial<DesktopConfig>) {
    window.desktopConfig.set(config);
    setConfig((conf) => ({ ...conf, ...config }));
  }

  onMount(async () => setAutostart(await window.desktopConfig.getAutostart()));

  async function toggleAutostart(next: boolean) {
    setAutostart(await window.desktopConfig.setAutostart(next));
  }

  const toggle = (key: "minimiseToTray" | "startMinimisedToTray" | "customFrame" | "discordRpc" | "spellchecker" | "hardwareAcceleration") => (
    <Toggle checked={!!config()[key]} onChange={(v) => set({ [key]: v })} />
  );

  return (
    <Column gap="lg">
      <SettingsSection id="startup" title={<Trans>Startup & window</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="exit_to_app"
            title={<Trans>Start with your computer</Trans>}
            description={<Trans>Launch Gangio when you log into your computer.</Trans>}
            control={<Toggle checked={autostart()} onChange={toggleAutostart} />}
          />
          <Show when={autostart()}>
            <SettingsRow
              icon="minimize"
              title={<Trans>Start in the tray</Trans>}
              description={<Trans>Gangio opens quietly in the system tray.</Trans>}
              control={toggle("startMinimisedToTray")}
            />
          </Show>
          <SettingsRow
            icon="cancel_presentation"
            title={<Trans>Close to tray</Trans>}
            description={<Trans>Instead of closing, Gangio hides in your tray.</Trans>}
            control={toggle("minimiseToTray")}
          />
          <SettingsRow
            icon="web_asset"
            title={<Trans>Gangio title bar</Trans>}
            description={<Trans>Use Gangio's own window frame instead of the system one.</Trans>}
            control={toggle("customFrame")}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="extras" title={<Trans>Extras</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="groups_2"
            title={<Trans>Discord status</Trans>}
            description={<Trans>Show that you're on Gangio in your Discord rich presence.</Trans>}
            control={toggle("discordRpc")}
          />
          <Show when={window.gangioGames}>
            <SettingsRow
              icon="sports_esports"
              title={<Trans>Show the game I'm playing</Trans>}
              description={<Trans>Detects games running on this computer, such as VALORANT or League of Legends, and shows them as your activity.</Trans>}
              control={<Toggle checked={shareGameEnabled()} onChange={setShareGame} />}
            />
          </Show>
          <Show when={window.gangioVoiceOverlay}>
            <SettingsRow
              icon="sports_esports"
              title={<Trans>In-game voice overlay</Trans>}
              description={<Trans>Show who is talking over your game during a call. Appears while Steam reports you in a game; hide it with Ctrl+Shift+O or ⌘+Shift+O on Mac.</Trans>}
              control={<Toggle checked={overlayEnabled()} onChange={toggleOverlay} />}
            />
          </Show>
          <SettingsRow
            icon="spellcheck"
            title={<Trans>Spellchecker</Trans>}
            description={<Trans>Show corrections and suggestions as you type.</Trans>}
            control={toggle("spellchecker")}
          />
          <SettingsRow
            icon="speed"
            title={<Trans>Hardware acceleration</Trans>}
            description={<Trans>Use your graphics card for smoother performance. Takes effect after a restart.</Trans>}
            control={toggle("hardwareAcceleration")}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="about" title={<Trans>About</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="desktop_windows"
            title={<Trans>Gangio for Desktop</Trans>}
            description={
              <>
                <Trans>Version</Trans> {window.native.versions.desktop()} · Electron {window.native.versions.electron()}
              </>
            }
          />
          <Show when={canCheckForUpdates()}>
            <SettingsRow
              icon="download"
              title={<Trans>Updates</Trans>}
              description={
                <Switch fallback={<Trans>New versions download by themselves in the background.</Trans>}>
                  <Match when={appUpdate().status === "ready"}>
                    <Trans>A new version of Gangio is ready</Trans>
                  </Match>
                  <Match when={appUpdate().status === "downloading"}>
                    <Trans>Downloading an update</Trans>
                  </Match>
                  <Match when={asked() && appUpdate().status === "none" && appUpdate().failed}>
                    <Trans>Couldn't check for updates. Try again in a minute.</Trans>
                  </Match>
                  <Match when={asked() && appUpdate().status === "none"}>
                    <Trans>You have the latest version.</Trans>
                  </Match>
                </Switch>
              }
              control={
                <Show
                  when={appUpdate().status === "ready"}
                  fallback={
                    <RowButton
                      disabled={appUpdate().status !== "none"}
                      onClick={() => {
                        checkForAppUpdate();
                        setAsked(true);
                      }}
                    >
                      <Show when={appUpdate().status === "checking"} fallback={<Trans>Check for updates</Trans>}>
                        <Trans>Checking…</Trans>
                      </Show>
                    </RowButton>
                  }
                >
                  <RowButton data-kind="primary" onClick={applyUpdate}>
                    <Trans>Restart now</Trans>
                  </RowButton>
                </Show>
              }
            />
          </Show>
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}
