import { parseSearch } from "./text/searchFilters";
import { Portal } from "solid-js/web";
import { PinnedSidebar } from "./text/PinnedSidebar";
import {
  Accessor,
  For,
  Match,
  Setter,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  useContext,
} from "solid-js";

import { GENNIE_ID, OFFICIAL_ACCOUNT_ID, channelMetaFor } from "@revolt/common/lib/gangio";
import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { Channel } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TextWithEmoji } from "@revolt/markdown";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { LAYOUT_SECTIONS } from "@revolt/state/stores/Layout";
import {
  Button,
  IconButton,
  NonBreakingText,
  OverflowingText,
  Spacer,
  UserStatus,
  dismissFloatingElements,
  typography,
} from "@revolt/ui";
import { SolidIcon } from "@revolt/ui/components/utils/SolidIcon";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { useVoice } from "@revolt/rtc";
import { isRedialing } from "@revolt/rtc/ringing";

import { HeaderIcon } from "../common/CommonHeader";
import { MobileMenu } from "../navigation/MobileMenu";

import { SidebarState } from "./text/TextChannel";
import { isThread } from "@revolt/common/lib/threads";

import { ThreadJoinButton, ThreadMembersButton, ThreadMenuButton, ThreadTitle, ThreadsButton } from "./Threads";

interface Props {
  /**
   * Channel to render header for
   */
  channel: Channel;

  /**
   * Sidebar state
   */
  sidebarState?: Accessor<SidebarState>;

  /**
   * Set sidebar state
   */
  setSidebarState?: Setter<SidebarState>;
}

/**
 * Common channel header component
 */
export function ChannelHeader(props: Props) {
  const { openModal, showError } = useModals();
  const [ringing, setRinging] = createSignal(false);
  const client = useClient();
  const { t } = useLingui();
  const state = useState();
  const voice = useVoice();
  const phone = useContext(MobileMenu);
  /** On phones the search box covers the header, and only while it is used */
  const [searching, setSearching] = createSignal(false);
  let pinAnchor!: HTMLSpanElement;
  const [pins, setPins] = createSignal<string>();
  createEffect(() => {
    if (pins() && pins() !== props.channel.id) setPins(undefined);
  });

  const searchValue = () => {
    if (!props.sidebarState) return null;

    const state = props.sidebarState();
    if (state.state === "search") {
      return state.query;
    } else {
      return "";
    }
  };

  // Search as you type: commit to the sidebar shortly after typing stops.
  let searchInput: HTMLInputElement | undefined;
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(searchTimer));

  const [history, setHistory] = createSignal<string[]>([]);
  const [draft, setDraft] = createSignal("");
  const historyKey = () => "search:" + client().user?.id + ":" + props.channel.id;
  function saveHistory(items: string[]) {
    setHistory(items);
    try { sessionStorage.setItem(historyKey(), JSON.stringify(items)); } catch {}
  }
  function remember(text: string) {
    if (text.length >= 2) saveHistory([text, ...history().filter(x => x !== text)].slice(0, 5));
  }
  const tokens = () => draft().trim().split(/\s+/);
  const suggestions = createMemo(() => {
    if (!draft()) return [];
    const match = tokens().at(-1)?.match(/^(in|from|mentions|has|scope):(.*)$/i);
    if (!match) return [];
    const prefix = match[1].toLowerCase();
    const q = match[2].replace(/^[@#]/, "").toLowerCase();
    const fits = (s?:string) => s?.toLowerCase().includes(q);
    const option = (label:string, id = label) => ({label, value: prefix + ":" + id});
    if (prefix === "has") return ["image","file","video","link","sound","embed","poll","forward","sticker"]
      .filter(fits).map(k => option(k));
    if (prefix === "scope") {
      const labels = {
        current: t`This conversation`, server: t`This server`, servers: t`All servers`,
        dms: t`All direct messages`, open: t`Open direct messages`,
        mixed: t`Servers and open DMs`, all: t`Servers and all DMs`, notes: t`Saved Notes`,
      };
      return Object.entries(labels).filter(([id,label]) =>
        (id !== "server" || props.channel.server) && (fits(id) || fits(label))
      ).map(([id,label]) => option(label, id));
    }
    const mode = parseSearch(draft()).scope ?? "current";
    const global = ["all","mixed","servers","dms","open"].includes(mode);
    if (prefix === "in") return (global || mode === "notes" ? client().channels.toList() : props.channel.server?.channels ?? [props.channel])
      .filter(c => {
        if (mode === "notes") return c.type === "SavedMessages";
        if (!fits(c.name ?? c.recipient?.username)) return false;
        if (c.serverId) return !["dms","open"].includes(mode) && c.type === "TextChannel" && c.havePermission("ViewChannel","ReadMessageHistory");
        return mode !== "servers" && (c.type === "Group" || (c.type === "DirectMessage" && (!["open","mixed"].includes(mode) || c.active)));
      })
      .slice(0,6).map(c => option((c.server?.name ?? "") + " #" + (c.name ?? c.recipient?.username ?? ""), c.id));
    const users = global ? client().users.toList() : props.channel.server
      ? client().serverMembers.filter(m => m.id.server === props.channel.serverId).map(m => m.user)
      : [client().user, ...Array.from(props.channel.recipientIds).map(id => client().users.get(id))];
    return users.filter(u => u && (fits(u.username) || fits(u.displayName))).slice(0,6)
      .map(u => option("@" + u!.username, u!.id));
  });
  function replaceDraft(text: string) {
    if (!searchInput) return;
    searchInput.value = text;
    searchInput.focus();
    onSearchInput(text);
  }
  function onSearchInput(value: string) {
    setDraft(value);
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const text = value.trim();
      if (text.length >= 2) {
        props.setSidebarState!({ state: "search", query: text });
      } else if (!text) {
        props.setSidebarState!({ state: "default" });
      }
    }, 250);
  }

  // Keep the box in sync when the query changes from elsewhere (e.g. Escape
  // closed the sidebar), but never overwrite what the user is typing.
  createEffect(() => {
    const value = searchValue();
    if (searchInput && value !== null && document.activeElement !== searchInput) {
      searchInput.value = value;
      setDraft(value);
    }
  });

  // filter hints under the box while it is focused
  const [hintsAt, setHintsAt] = createSignal<{ left: number; top: number; width: number }>();
  createEffect(() => {
    void props.channel.id;
    try { setHistory(JSON.parse(sessionStorage.getItem(historyKey()) ?? "[]")); }
    catch { setHistory([]); }
    setDraft("");
    setHintsAt();
    clearTimeout(searchTimer);
  });
  let hintBox: HTMLDivElement | undefined;
  const showHints = () => {
    if (!searchInput) return;
    const r = (searchInput.parentElement ?? searchInput).getBoundingClientRect();
    const width = Math.min(window.innerWidth - 16, Math.max(r.width, 340));
    // keep it on screen when the box sits near the right edge
    setHintsAt({ left: Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8)), top: r.bottom + 6, width });
  };
  createEffect(() => {
    if (!hintsAt()) return;
    window.addEventListener("resize", showHints);
    onCleanup(() => window.removeEventListener("resize", showHints));
  });
  function addFilter(filter: string) {
    if (!searchInput) return;
    const current = searchInput.value.trim();
    searchInput.value = current ? `${current} ${filter}` : filter;
    searchInput.focus();
    setDraft(searchInput.value);
    // filters that need a value wait for it; complete ones search right away
    if (!filter.endsWith(":")) onSearchInput(searchInput.value);
  }

  function clearSearch() {
    clearTimeout(searchTimer);
    setDraft("");
    if (searchInput) searchInput.value = "";
    props.setSidebarState!({ state: "default" });
  }

  return (
    <>
      <Switch>
        <Match when={isThread(props.channel)}>
          <ThreadTitle channel={props.channel} />
        </Match>
        <Match
          when={
            props.channel.type === "TextChannel" ||
            props.channel.type === "Group"
          }
        >
          <HeaderIcon>
            <Symbol>{props.channel.isVoice ? "volume_up" : channelMetaFor(props.channel.serverId)?.[props.channel.id]?.kind === "media" ? "photo_library" : "grid_3x3"}</Symbol>
          </HeaderIcon>
          <NonBreakingText
            class={typography({ class: "title", size: "medium" })}
            style={phone?.mobile() ? { "min-width": 0, overflow: "hidden", "text-overflow": "ellipsis", "margin-inline-start": "6px" } : undefined}
            onClick={() =>
              openModal({
                type: "channel_info",
                channel: props.channel,
              })
            }
          >
            <TextWithEmoji content={props.channel.name!} />
          </NonBreakingText>
          <Show when={props.channel.description && !phone?.mobile()}>
            <Divider />
            <a
              class={descriptionLink}
              onClick={() =>
                openModal({
                  type: "channel_info",
                  channel: props.channel,
                })
              }
              use:floating={{
                tooltip: {
                  placement: "bottom",
                  content: t`Click to show full description`,
                },
              }}
            >
              <OverflowingText
                class={typography({ class: "title", size: "small" })}
              >
                <TextWithEmoji
                  content={props.channel.description?.split("\n").shift()}
                />
              </OverflowingText>
            </a>
          </Show>
        </Match>
        <Match when={props.channel.type === "DirectMessage"}>
          <HeaderIcon>
            <Symbol>alternate_email</Symbol>
          </HeaderIcon>
          <TextWithEmoji content={props.channel.recipient?.username ?? ""} />
          <Show when={props.channel.recipient?.presence}>
            <UserStatus status={props.channel.recipient!.presence} userId={props.channel.recipient?.id} size="8px" />
          </Show>
        </Match>
        <Match when={props.channel.type === "SavedMessages"}>
          <HeaderIcon>
            <Symbol>note_stack</Symbol>
          </HeaderIcon>
          <Trans>Saved Notes</Trans>
        </Match>
      </Switch>

      <Spacer />

      <Show
        when={
          (props.channel.type === "Group" || props.channel.serverId) &&
          !isThread(props.channel) &&
          props.channel.orPermission("ManageChannel", "ManagePermissions")
        }
      >
        <IconButton
          onPress={() =>
            openModal({
              type: "settings",
              config: "channel",
              context: props.channel,
            })
          }
          use:floating={{
            tooltip: {
              placement: "bottom",
              content: t`Channel Settings`,
            },
          }}
        >
          <SolidIcon name="settings" size={20} />
        </IconButton>
      </Show>

      <Show when={props.channel.type === "Group" && !isThread(props.channel)}>
        <Button
          variant="text"
          size="icon"
          onPress={() =>
            openModal({
              type: "add_members_to_group",
              group: props.channel,
              client: client(),
            })
          }
          use:floating={{
            tooltip: {
              placement: "bottom",
              content: t`Add friends to group`,
            },
          }}
        >
          <SolidIcon name="invite" size={20} />
        </Button>
      </Show>

      <Show
        when={
          props.channel.type === "DirectMessage" &&
          !props.channel.recipientIds.has(OFFICIAL_ACCOUNT_ID) &&
          !props.channel.recipientIds.has(GENNIE_ID)
        }
      >
        <div
          class={css({
            position: "relative",
          })}
        >
          <IconButton
            onPress={async () => {
              dismissFloatingElements();
              if (voice.channel()?.id === props.channel.id) {
                voice.disconnect();
                return;
              }

              if (ringing()) return;
              const target = props.channel;
              const start = target.voiceParticipants.size === 0;
              setRinging(true);
              try {
                await voice.connect(target);
                if (voice.channel()?.id !== target.id) return;

                // Only send message if no one is in it
                if (start) {
                  const startTime = Date.now();
                  const msg = await target.sendMessage({
                    content: `[CALL_START_EVENT:${startTime}]`,
                  });
                  
                  // Best-effort duration tracker: wait for call to start, then wait for it to empty
                  let hasConnected = target.voiceParticipants.size > 0;
                  const checkInterval = setInterval(() => {
                    const currentParticipants = target.voiceParticipants.size;
                    if (isRedialing()) return;
                    if (!hasConnected && currentParticipants > 0) {
                      hasConnected = true;
                    } else if ((hasConnected || Date.now() - startTime > 60000) && currentParticipants === 0) {
                      clearInterval(checkInterval);
                      const duration = Math.floor((Date.now() - startTime) / 1000);
                      msg.edit({ content: `[CALL_END_EVENT:${startTime}:${duration}]` }).catch(() => {});
                    }
                  }, 3000);
                }
              } catch (err) {
                showError(err);
              } finally {
                setRinging(false);
              }
            }}
            variant={voice.channel()?.id === props.channel.id ? "tonal" : "standard"}
            use:floating={{
              tooltip: {
                placement: "bottom",
                content: createMemo(() => {
                  if (voice.channel()?.id === props.channel.id) return t`Leave Call`;
                  if (props.channel.voiceParticipants.size > 0) {
                    const cl = client();
                    const names = [...props.channel.voiceParticipants.values()]
                      .map((p) => cl.users.get(p.userId)?.username ?? t`Someone`)
                      .join(", ");
                    return t`${names} is in the call`;
                  }
                  return t`Start Voice Call`;
                })() as string,
              },
            }}
          >
            <Show when={voice.channel()?.id === props.channel.id} fallback={<SolidIcon name="phone" size={19} />}>
              <SolidIcon name="hangup" size={20} />
            </Show>
          </IconButton>
          <Show when={props.channel.voiceParticipants.size > 0 && voice.channel()?.id !== props.channel.id}>
            <div
              class={css({
                position: "absolute",
                bottom: "-2px",
                right: "-2px",
                display: "flex",
                gap: "2px",
                padding: "2px",
                borderRadius: "var(--borderRadius-circle)",
                background: "var(--md-sys-color-primary)",
                color: "var(--md-sys-color-on-primary)",
                boxShadow: "var(--shadow-sm)",
              })}
            >
              <Symbol size={10} fill>
                fiber_manual_record
              </Symbol>
              <Show
                when={[...props.channel.voiceParticipants.values()].some((p) =>
                  p.isScreensharing(),
                )}
              >
                <Symbol size={10}>screen_share</Symbol>
              </Show>
            </div>
          </Show>
        </div>
      </Show>

      <Show when={isThread(props.channel)}>
        <ThreadJoinButton channel={props.channel} />
        <ThreadMembersButton channel={props.channel} />
      </Show>
      <Show when={(props.channel.type === "TextChannel" && props.channel.serverId) || isThread(props.channel)}>
        <ThreadsButton
          channel={props.channel}
          openPanel={props.setSidebarState ? (id) => props.setSidebarState!({ state: "thread", id }) : undefined}
        />
      </Show>
      <Show when={isThread(props.channel)}>
        <ThreadMenuButton channel={props.channel} />
      </Show>

      <Show when={props.sidebarState}>
        <span ref={pinAnchor} style={{ display: "inline-flex" }}>
          <IconButton
            aria-label={t`View pinned messages`}
            use:floating={{ tooltip: { placement: "bottom", content: t`View pinned messages` } }}
            onPress={() => { dismissFloatingElements(); setPins(pins() ? undefined : props.channel.id); }}
          >
            <SolidIcon name="pin" size={20} />
          </IconButton>
        </span>
        <Show when={pins() === props.channel.id}>
          <Portal>
            <PinnedSidebar channel={props.channel} anchor={pinAnchor} onClose={() => setPins(undefined)} />
          </Portal>
        </Show>
      </Show>

      <Show when={props.sidebarState && props.channel.type !== "SavedMessages"}>
        <IconButton
          onPress={() => {
            if (phone?.mobile()) {
              const open = props.sidebarState!().state === "default" && phone.members();
              props.setSidebarState!({ state: "default" });
              phone.setMembers(!open);
              return;
            }
            if (props.sidebarState!().state === "default") {
              state.layout.toggleSectionState(
                LAYOUT_SECTIONS.MEMBER_SIDEBAR,
                true,
              );
            } else {
              state.layout.setSectionState(
                LAYOUT_SECTIONS.MEMBER_SIDEBAR,
                true,
                true,
              );

              props.setSidebarState!({
                state: "default",
              });
            }
          }}
          use:floating={{
            tooltip: {
              placement: "bottom",
              content: t`View members`,
            },
          }}
        >
          <SolidIcon name="users" size={20} />
        </IconButton>
      </Show>

      <Show when={searchValue() !== null && phone?.mobile()}>
        <IconButton
          aria-label={t`Search messages`}
          onPress={() => {
            setSearching(true);
            searchInput?.focus();
          }}
        >
          <SolidIcon name="search" size={20} />
        </IconButton>
      </Show>

      <Show when={searchValue() !== null}>
        <div
          data-phone={phone?.mobile() ? "" : undefined}
          data-open={searching() || draft() ? "" : undefined}
          onFocusOut={() => setSearching(false)}
          class={css({
            position: "relative",
            display: "flex",
            alignItems: "center",
            "&[data-phone]": {
              position: "absolute",
              inset: 0,
              zIndex: 2,
              padding: "0 8px",
              background: "var(--md-sys-color-surface-container-low)",
              "& > input, & > input:focus": { width: "100%", fontSize: "16px" },
              "& > span": { left: "20px" },
              "& > button": { right: "16px" },
              "&:not([data-open])": { opacity: 0, pointerEvents: "none" },
            },
          })}
        >
          <span
            class={css({
              position: "absolute",
              left: "12px",
              display: "flex",
              pointerEvents: "none",
              color: "var(--md-sys-color-on-surface-variant)",
            })}
          >
            <Symbol size={18}>search</Symbol>
          </span>
          <input
            ref={searchInput}
            class={css({
              height: "40px",
              width: "240px",
              paddingInline: "38px 34px",
              borderRadius: "var(--borderRadius-full)",
              border: "none",
              outline: "none",
              color: "var(--md-sys-color-on-surface)",
              background: "var(--md-sys-color-surface-container-high)",
              transition: "width 160ms, box-shadow 120ms",
              "&:focus": {
                width: "300px",
                boxShadow:
                  "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-primary) 60%, transparent)",
              },
              "&::placeholder": {
                color: "var(--md-sys-color-on-surface-variant)",
              },
            })}
            placeholder={t`Search messages`}
            onInput={(e) => onSearchInput(e.currentTarget.value)}
            onFocus={showHints}
            onTransitionEnd={() => { if (hintsAt()) showHints(); }}
            onBlur={e => { if (!hintBox?.contains(e.relatedTarget as Node)) setHintsAt(); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" && hintsAt() && hintBox) { e.preventDefault(); hintBox.querySelector("button")?.focus(); }
              if (e.key === "Escape") { clearSearch(); setHintsAt(); }
              if (e.key === "Enter") { remember(e.currentTarget.value.trim()); setHintsAt(); e.currentTarget.blur(); }
            }}
          />
          <Show when={hintsAt()}>
            {(at) => (
              <Portal><SearchHints ref={hintBox}
                onFocusOut={e=>{ if(e.relatedTarget !== searchInput && !hintBox?.contains(e.relatedTarget as Node)) setHintsAt(); }}
                onKeyDown={e=>{
                  if(e.key === "Escape"){ e.stopPropagation(); searchInput?.focus(); setHintsAt(); }
                  if(e.key === "ArrowDown" || e.key === "ArrowUp"){
                    e.preventDefault();
                    const buttons=Array.from(e.currentTarget.querySelectorAll("button"));
                    buttons.at((buttons.indexOf(e.target as HTMLButtonElement)+(e.key==="ArrowDown"?1:-1))%buttons.length)?.focus();
                  }
                }}
                style={{ left: `${at().left}px`, top: `${at().top}px`, width: `${at().width}px` }}
                onMouseDown={(e) => e.preventDefault()}
              >
                <div style={{ display: "flex", "flex-wrap": "wrap", gap: "4px" }}>
                  <For each={tokens()}>{(token,i) => <Show when={/^[a-z]+:.+/i.test(token)}>
                    <button type="button" style={{width:"auto", "max-width":"100%", "overflow-wrap":"anywhere", background:"var(--md-sys-color-surface-container-highest)"}}
                      onClick={() => replaceDraft(tokens().filter((_,j)=>i()!==j).join(" "))}>{token} ×</button>
                  </Show>}</For>
                </div>
                <For each={suggestions()}>{item =>
                  <button type="button" onClick={() => replaceDraft([...tokens().slice(0,-1),item.value].join(" ")+" ")}>{item.label}</button>
                }</For>
                <div class="title">
                  <Symbol size={15}>filter_alt</Symbol>
                  <Trans>Search filters</Trans>
                </div>
                <For
                  each={[
                    { key: "scope:", hint: t`Select a search scope` },
                    { key: "hostname:", hint: t`Link domain` },
                    { key: "exclude:", hint: t`Exclude a word` },
                    { key: "range:", hint: "2026-01-01..2026-01-31" },
                    { key: "from:", hint: t`a username or user ID` },
                    { key: "mentions:", hint: t`a username or user ID` },
                    { key: "in:", hint: t`a channel name or ID` },
                    { key: "filename:", hint: t`part of an attachment name` },
                    { key: "has:", hint: t`image, video, sound, file, link or embed` },
                    { key: "pinned:true", label: "pinned:", hint: t`only pinned messages` },
                    { key: "on:", hint: t`a day, like today or 2026-12-14` },
                    { key: "before:", hint: t`sent before a day` },
                    { key: "after:", hint: t`sent after a day` },
                    { key: "sort:", hint: t`latest, oldest or relevance` },
                  ]}
                >
                  {(f, i) => (
                    <button type="button" style={{ "animation-delay": `${i() * 18}ms` }} onClick={() => addFilter(f.key)}>
                      <code>{f.label ?? f.key}</code>
                      <span class="hint">{f.hint}</span>
                      <span class="plus"><Symbol size={18}>add</Symbol></span>
                    </button>
                  )}
                </For>
                <Show when={history().length}>
                  <div class="title"><Trans>Recent searches</Trans> <button type="button" onClick={() => saveHistory([])}><Trans>Clear</Trans></button></div>
                  <For each={history()}>{text => <button type="button" onClick={() => {
                    searchInput!.value = text;
                    onSearchInput(text);
                    setHintsAt();
                  }}>{text}</button>}</For>
                </Show>
              </SearchHints></Portal>
            )}
          </Show>
          <Show when={searchValue()}>
            <button
              type="button"
              aria-label={t`Clear search`}
              onClick={clearSearch}
              class={css({
                position: "absolute",
                right: "6px",
                display: "grid",
                placeItems: "center",
                width: "28px",
                height: "28px",
                border: "none",
                borderRadius: "50%",
                cursor: "pointer",
                color: "var(--md-sys-color-on-surface-variant)",
                background: "transparent",
                "&:hover": {
                  background:
                    "color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent)",
                },
              })}
            >
              <Symbol size={16}>close</Symbol>
            </button>
          </Show>
        </div>
      </Show>
    </>
  );
}

/**
 * Vertical divider between name and topic
 */
const Divider = styled("div", {
  base: {
    height: "20px",
    margin: "0px 5px",
    paddingLeft: "1px",
    backgroundColor: "var(--md-sys-color-outline-variant)",
  },
});

/**
 * Link for the description
 */
const descriptionLink = css({
  minWidth: 0,
});

const SearchHints = styled("div", {
  base: {
    position: "fixed",
    zIndex: 1000,
    maxHeight: "min(420px, 65dvh)",
    overflowY: "auto",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    gap: "1px",
    padding: "6px",
    borderRadius: "12px",
    background: "var(--md-sys-color-surface-container)",
    border: "1px solid var(--gangio-divider)",
    boxShadow: "0 12px 28px -8px rgba(0, 0, 0, 0.5)",
    animation: "gangioSettleIn 0.16s cubic-bezier(.23, 1, .32, 1)",
    transformOrigin: "top center",
    "& .title": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      padding: "4px 8px 6px",
      fontSize: "11px",
      fontWeight: 700,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& button": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "5px 6px",
      animation: "gangioNoteIn 0.22s cubic-bezier(.23, 1, .32, 1) backwards",
      border: "none",
      borderRadius: "7px",
      cursor: "pointer",
      textAlign: "start",
      fontSize: "13.5px",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "transparent",
      transition: "background var(--transitions-fast)",
      "&:hover": {
        background: "color-mix(in srgb, var(--md-sys-color-on-surface) 8%, transparent)",
      },
      "& code": {
        flexShrink: 0,
        padding: "2px 7px",
        borderRadius: "6px",
        fontFamily: "inherit",
        fontWeight: 700,
        color: "var(--md-sys-color-on-surface)",
        background: "var(--md-sys-color-surface-container-highest)",
      },
      "& .hint": { flex: 1, minWidth: 0, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" },
      "& .plus": {
        display: "inline-flex",
        opacity: 0.45,
        transition: "opacity var(--transitions-fast), transform var(--transitions-fast)",
      },
      "&:hover .plus": { opacity: 1, transform: "rotate(90deg)" },
    },
  },
});
