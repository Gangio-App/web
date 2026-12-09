import { For, JSX } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useUser } from "@revolt/client";
import {
  UNICODE_EMOJI_PACKS,
  UnicodeEmoji,
  UnicodeEmojiPacks,
} from "@revolt/markdown/emoji/UnicodeEmoji";
import { useState } from "@revolt/state";
import type { TypeTheme } from "@revolt/state/stores/Theme";
import { Avatar, Column, MessageContainer } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import {
  FONT_KEYS,
  Fonts,
  MONOSPACE_FONT_KEYS,
  MonospaceFonts,
} from "@revolt/ui/themes/fonts";

import { Choice, SettingsCard, SettingsRow, Toggle } from "../../_layout/Rows";
import { SettingsSection } from "../../_layout/Section";

const ACCENTS = [
  "#5470ec",
  "#10b981",
  "#0ea5e9",
  "#8c5fd3",
  "#e0569b",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#64748b",
];

const EMOJI_NAMES: Record<UnicodeEmojiPacks, string> = {
  "fluent-3d": "Fluent 3D",
  "fluent-color": "Fluent Color",
  "fluent-flat": "Fluent Flat",
  mutant: "Mutant Remix",
  noto: "Noto",
  openmoji: "OpenMoji",
  twemoji: "Twemoji",
};

/**
 * Appearance: every change applies straight away
 */
export function AppearanceMenu() {
  const { t } = useLingui();
  const user = useUser();
  const state = useState();

  const accent = () => state.theme.m3Accent.toLowerCase();
  const custom = () => !ACCENTS.includes(accent());

  return (
    <Column gap="lg">
      <Preview>
        <MessageContainer
          avatar={<Avatar size={36} src={user()?.animatedAvatarURL} fallback={user()?.displayName} />}
          timestamp={new Date()}
          username={user()?.displayName}
          isLink="hide"
        >
          {t`This is how your chat looks. Changes apply as you make them.`}
        </MessageContainer>
        <MessageContainer
          avatar={<Avatar size={36} fallback="G" />}
          timestamp={new Date()}
          username="Gangio"
          isLink="hide"
        >
          <span>
            <code class={css({ fontFamily: "var(--fonts-monospace)" })}>npm run gang</code>{" "}
            <a class="mention">@{user()?.username}</a>
          </span>
        </MessageContainer>
        <div class="chips">
          <span class="chip on">
            <Symbol size={16}>check</Symbol>
            <Trans>Accent</Trans>
          </span>
          <span class="chip">
            <Trans>Surface</Trans>
          </span>
          <span class="toggle">
            <i />
          </span>
        </div>
      </Preview>

      <SettingsSection id="theme" title={<Trans>Theme</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="contrast"
            title={<Trans>Mode</Trans>}
            below={
              <Choice<TypeTheme["mode"]>
                value={state.theme.mode}
                onChange={(mode) => state.theme.setMode(mode)}
                options={[
                  { value: "dark", label: t`Dark`, icon: "dark_mode" },
                  { value: "light", label: t`Light`, icon: "light_mode" },
                  { value: "system", label: t`Match system`, icon: "computer" },
                ]}
              />
            }
          />
          <SettingsRow
            icon="palette"
            title={<Trans>Accent colour</Trans>}
            description={<Trans>Used for buttons, switches, highlights and selections.</Trans>}
            below={
              <Swatches>
                <For each={ACCENTS}>
                  {(colour) => (
                    <button
                      type="button"
                      style={{ background: colour }}
                      data-on={accent() === colour ? "" : undefined}
                      aria-label={colour}
                      onClick={() => state.theme.setM3Accent(colour)}
                    >
                      <Symbol size={18}>check</Symbol>
                    </button>
                  )}
                </For>
                <label
                  class="custom"
                  data-on={custom() ? "" : undefined}
                  style={custom() ? { background: accent() } : undefined}
                  title={t`Custom colour`}
                >
                  <Symbol size={18}>{custom() ? "check" : "colorize"}</Symbol>
                  <input
                    type="color"
                    value={accent()}
                    onInput={(e) => state.theme.setM3Accent(e.currentTarget.value)}
                  />
                </label>
              </Swatches>
            }
          />
          <SettingsRow
            icon="tune"
            title={<Trans>Colour style</Trans>}
            description={<Trans>How much of your accent tints the rest of the app.</Trans>}
            below={
              <Choice<TypeTheme["m3Variant"]>
                value={state.theme.m3Variant}
                onChange={(v) => state.theme.setM3Variant(v)}
                options={[
                  { value: "tonal_spot", label: t`Balanced` },
                  { value: "neutral", label: t`Subtle` },
                  { value: "vibrant", label: t`Vibrant` },
                  { value: "monochrome", label: t`Monochrome` },
                ]}
              />
            }
          />
          <SettingsRow
            icon="brightness_6"
            title={<Trans>Contrast</Trans>}
            below={
              <Choice<string>
                value={state.theme.m3Contrast.toFixed(1)}
                onChange={(v) => state.theme.setM3Contrast(Number(v))}
                options={[
                  { value: "-1.0", label: t`Soft` },
                  { value: "0.0", label: t`Normal` },
                  { value: "0.5", label: t`More` },
                  { value: "1.0", label: t`High` },
                ]}
              />
            }
          />
          <SettingsRow
            icon="blur_on"
            title={<Trans>Glass effects</Trans>}
            description={<Trans>Blur behind menus and panels. Turn off if things feel slow.</Trans>}
            control={<Toggle checked={state.theme.blur} onChange={() => state.theme.toggleBlur()} />}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="text" title={<Trans>Text & spacing</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="format_size"
            title={<Trans>Message text size</Trans>}
            below={
              <Range
                min={12}
                max={24}
                value={state.theme.messageSize}
                onInput={(v) => (state.theme.messageSize = v)}
                reset={14}
              />
            }
          />
          <SettingsRow
            icon="format_line_spacing"
            title={<Trans>Space between message groups</Trans>}
            below={
              <Range
                min={0}
                max={24}
                value={state.theme.messageGroupSpacing}
                onInput={(v) => (state.theme.messageGroupSpacing = v)}
                reset={12}
              />
            }
          />
          <SettingsRow
            icon="text_fields"
            title={<Trans>Interface font</Trans>}
            control={
              <Select
                value={state.theme.interfaceFont}
                onChange={(v) => state.theme.setInterfaceFont(v as Fonts)}
              >
                <For each={FONT_KEYS}>{(key) => <option value={key}>{key}</option>}</For>
              </Select>
            }
          />
          <SettingsRow
            icon="code"
            title={<Trans>Code font</Trans>}
            control={
              <Select
                value={state.theme.monospaceFont}
                onChange={(v) => state.theme.setMonospaceFont(v as MonospaceFonts)}
              >
                <For each={MONOSPACE_FONT_KEYS}>{(key) => <option value={key}>{key}</option>}</For>
              </Select>
            }
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection id="chat" title={<Trans>Chat</Trans>}>
        <SettingsCard>
          <SettingsRow
            icon="send"
            title={<Trans>Show send button</Trans>}
            description={<Trans>Adds a send button next to the message box.</Trans>}
            control={
              <Toggle
                checked={!!state.settings.getValue("appearance:show_send_button")}
                onChange={(v) => state.settings.setValue("appearance:show_send_button", v)}
              />
            }
          />
          <SettingsRow
            icon="mood"
            title={<Trans>Emoji style</Trans>}
            description={<Trans>Changes how emoji look for you.</Trans>}
            below={
              <Packs>
                <For each={UNICODE_EMOJI_PACKS}>
                  {(pack) => (
                    <button
                      type="button"
                      data-on={state.settings.getValue("appearance:unicode_emoji") === pack ? "" : undefined}
                      onClick={() => state.settings.setValue("appearance:unicode_emoji", pack as never)}
                    >
                      <span class="row">
                        <UnicodeEmoji emoji="😃" pack={pack} />
                        <UnicodeEmoji emoji="😂" pack={pack} />
                        <UnicodeEmoji emoji="🤔" pack={pack} />
                      </span>
                      <small>{EMOJI_NAMES[pack]}</small>
                    </button>
                  )}
                </For>
              </Packs>
            }
          />
        </SettingsCard>
      </SettingsSection>
    </Column>
  );
}

function Range(props: { min: number; max: number; value: number; reset: number; onInput: (v: number) => void }) {
  const { t } = useLingui();
  const pct = () => ((Number(props.value) - props.min) / (props.max - props.min)) * 100;
  return (
    <RangeBase>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={1}
        value={props.value}
        style={{ "--pct": `${pct()}%` } as JSX.CSSProperties}
        onInput={(e) => props.onInput(Number(e.currentTarget.value))}
      />
      <b>{Number(props.value)}px</b>
      <button
        type="button"
        title={t`Reset`}
        disabled={Number(props.value) === props.reset}
        onClick={() => props.onInput(props.reset)}
      >
        <Symbol size={18}>restart_alt</Symbol>
      </button>
    </RangeBase>
  );
}

function Select(props: { value: string; onChange: (v: string) => void; children: JSX.Element }) {
  return (
    <SelectBase value={props.value} onChange={(e) => props.onChange(e.currentTarget.value)}>
      {props.children}
    </SelectBase>
  );
}

const Preview = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "var(--message-group-spacing)",
    padding: "16px 12px 14px",
    borderRadius: "18px",
    background: "var(--md-sys-color-surface-container-low, var(--md-sys-color-surface-container))",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .mention": {
      padding: "0 3px",
      borderRadius: "4px",
      fontWeight: 600,
      color: "var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 16%, transparent)",
    },
    "& .chips": { display: "flex", alignItems: "center", gap: "8px", padding: "4px 8px 0" },
    "& .chip": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      height: "30px",
      padding: "0 12px",
      borderRadius: "10px",
      fontSize: "12.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
    },
    "& .chip.on": { color: "var(--md-sys-color-on-primary)", background: "var(--md-sys-color-primary)" },
    "& .toggle": {
      position: "relative",
      width: "40px",
      height: "24px",
      marginLeft: "auto",
      borderRadius: "999px",
      background: "var(--md-sys-color-primary)",
    },
    "& .toggle i": {
      position: "absolute",
      top: "3px",
      right: "3px",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      background: "var(--md-sys-color-on-primary)",
    },
  },
});

const Swatches = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "10px",
    "& button, & .custom": {
      position: "relative",
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      padding: 0,
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "#fff",
      transition: "transform 0.12s, box-shadow 0.12s",
      _hover: { transform: "scale(1.08)" },
    },
    "& button > *": { opacity: 0, transition: "opacity 0.12s" },
    "& [data-on]": {
      boxShadow: "0 0 0 2px var(--md-sys-color-surface-container), 0 0 0 4px var(--md-sys-color-on-surface)",
    },
    "& [data-on] > *": { opacity: 1 },
    "& .custom": {
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-highest)",
    },
    "& .custom[data-on]": { color: "#fff" },
    "& .custom input": { position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer" },
  },
});

const RangeBase = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    "& input": {
      flex: 1,
      height: "6px",
      appearance: "none",
      borderRadius: "999px",
      cursor: "pointer",
      background:
        "linear-gradient(to right, var(--md-sys-color-primary) var(--pct), color-mix(in srgb, var(--md-sys-color-on-surface) 18%, transparent) var(--pct))",
      "&::-webkit-slider-thumb": {
        appearance: "none",
        width: "18px",
        height: "18px",
        borderRadius: "50%",
        background: "var(--md-sys-color-primary)",
        boxShadow: "0 0 0 4px color-mix(in srgb, var(--md-sys-color-primary) 22%, transparent)",
      },
      "&::-moz-range-thumb": {
        width: "18px",
        height: "18px",
        border: "none",
        borderRadius: "50%",
        background: "var(--md-sys-color-primary)",
      },
    },
    "& b": { minWidth: "38px", fontSize: "13px", fontWeight: 800, textAlign: "right" },
    "& button": {
      display: "grid",
      placeItems: "center",
      width: "30px",
      height: "30px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      _hover: { background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)" },
      _disabled: { opacity: 0.3, cursor: "default" },
    },
  },
});

const SelectBase = styled("select", {
  base: {
    height: "36px",
    minWidth: "160px",
    padding: "0 10px",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-high)",
    outline: "none",
    "&:focus": { boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)" },
    "& option": { color: "var(--md-sys-color-on-surface)", background: "var(--md-sys-color-surface-container-high)" },
  },
});

const Packs = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))",
    gap: "8px",
    "& button": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      padding: "10px 8px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& button[data-on]": {
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-primary)",
      background: "color-mix(in srgb, var(--md-sys-color-primary) 10%, transparent)",
    },
    "& .row": { display: "flex", gap: "4px", fontSize: "20px" },
    "& small": { fontSize: "12px", fontWeight: 700 },
  },
});
