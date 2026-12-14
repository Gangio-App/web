import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Language, Languages, browserPreferredLanguage } from "@revolt/i18n";
import type { LanguageEntry } from "@revolt/i18n/Languages";
import { timeLocale } from "@revolt/i18n/dayjs";
import { UnicodeEmoji } from "@revolt/markdown/emoji";
import { useState } from "@revolt/state";
import { Column, Time } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { SearchBox } from "../_layout/Fields";
import { Choice, RowButton, SettingsCard, SettingsRow, Toggle } from "../_layout/Rows";
import { SettingsSection } from "../_layout/Section";

/**
 * Language, date and time
 */
export function LanguageSettings() {
  const state = useState();
  const { t, i18n } = useLingui();
  const [query, setQuery] = createSignal("");

  const current = () => Languages[i18n().locale as never] as LanguageEntry;

  // the browser's language goes first
  const languages = createMemo(() => {
    const list = Object.keys(Languages).map((x) => [x, Languages[x as keyof typeof Languages]] as const);
    const preferred = browserPreferredLanguage();
    const i = list.findIndex((lang) => lang[0].replace(/_/g, "-") == preferred);
    if (i > 0) list.unshift(list.splice(i, 1)[0]);
    return list;
  });

  const shown = () => {
    const q = query().trim().toLowerCase();
    return q ? languages().filter(([id, l]) => l.display.toLowerCase().includes(q) || id.toLowerCase().includes(q)) : languages();
  };

  const isRTL = () => state.get("locale").options.rtl ?? current().rtl;
  const date = () => timeLocale()[1].formats.L;
  const time = () => timeLocale()[1].formats.LT;

  const lastWeek = new Date();
  lastWeek.setDate(lastWeek.getDate() - 7);

  return (
    <Column gap="lg">
      <SettingsSection
        id="language"
        title={<Trans>Language</Trans>}
        description={
          <>
            <Trans>Currently</Trans> <b>{current().display}</b>
          </>
        }
      >
        <SearchBox value={query()} onInput={(e) => setQuery(e.currentTarget.value)} placeholder={t`Search languages`} />
        <Grid>
          <For each={shown()}>
            {([id, lang]) => (
              <button
                type="button"
                data-on={id === i18n().locale ? "" : undefined}
                onClick={() => state.locale.switch(id as Language)}
              >
                <span class="flag">
                  <UnicodeEmoji emoji={lang.emoji} />
                </span>
                <span class="name">{lang.display}</span>
                <Show when={lang.verified}>
                  <Symbol size={16} fill>
                    verified
                  </Symbol>
                </Show>
                <Show when={lang.incomplete}>
                  <span class="part" title={t`Not fully translated yet`}>
                    <Symbol size={16}>pending</Symbol>
                  </span>
                </Show>
              </button>
            )}
          </For>
        </Grid>
        <SettingsCard>
          <SettingsRow
            icon="format_textdirection_r_to_l"
            title={<Trans>Right-to-left layout</Trans>}
            description={<Trans>Flip the interface for right-to-left languages.</Trans>}
            control={<Toggle checked={!!isRTL()} onChange={(v) => state.locale.setRTL(v)} />}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="time" title={<Trans>Date & time</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="calendar_month"
            title={<Trans>Date format</Trans>}
            control={
              <RowButton type="button" onClick={() => state.locale.resetDateFormat()}>
                <Trans>Default</Trans>
              </RowButton>
            }
            below={
              <Choice<string>
                value={date()}
                onChange={(v) => state.locale.setDateFormat(v as never)}
                options={[
                  { value: "DD/MM/YYYY", label: t`Day first`, hint: <Time format="date" value={lastWeek} /> },
                  { value: "MM/DD/YYYY", label: t`Month first`, hint: <Time format="dateAmerican" value={lastWeek} /> },
                  { value: "YYYY-MM-DD", label: t`ISO`, hint: <Time format="iso8601" value={lastWeek} /> },
                ]}
              />
            }
          />
          <SettingsRow
            icon="schedule"
            title={<Trans>Time format</Trans>}
            control={
              <RowButton type="button" onClick={() => state.locale.resetTimeFormat()}>
                <Trans>Default</Trans>
              </RowButton>
            }
            below={
              <Choice<string>
                value={time() === "HH:mm" ? "HH:mm" : "h:mm A"}
                onChange={(v) => state.locale.setTimeFormat(v as never)}
                options={[
                  { value: "HH:mm", label: t`24 hours`, hint: <Time format="time24" value={new Date()} /> },
                  { value: "h:mm A", label: t`12 hours`, hint: <Time format="time12" value={new Date()} /> },
                ]}
              />
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="help" title={<Trans>Help translate</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="translate"
            title={<Trans>Contribute a language</Trans>}
            description={<Trans>Help finish an existing language or start a new one.</Trans>}
            chevron
            onClick={() => window.open("https://gangio.pro/language/contribution/", "_blank")}
          />
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
    gap: "8px",
    maxHeight: "340px",
    overflowY: "auto",
    padding: "2px",
    "& button": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "10px 12px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 700,
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container)",
      boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
      _hover: { background: "var(--md-sys-color-surface-container-high)" },
    },
    "& button[data-on]": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 8%, transparent)",
    },
    "& .flag": { fontSize: "20px", lineHeight: 1, flexShrink: 0 },
    "& .name": { flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
    "& svg, & .part": { flexShrink: 0, color: "var(--md-sys-color-on-surface-variant)" },
  },
});
