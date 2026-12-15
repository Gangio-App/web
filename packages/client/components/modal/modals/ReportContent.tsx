import { For, Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { API, Message as MessageI, Server, User } from "stoat.js";
import { styled } from "styled-system/jsx";

import { Message } from "@revolt/app";
import { Avatar, Dialog, DialogProps, Initials } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

import { Sheet, SheetHead } from "./Sheet";

const MAX_DETAIL = 1000;

const CONTENT_REPORT_REASONS: API.ContentReportReason[] = [
  "Illegal",
  "IllegalGoods",
  "IllegalExtortion",
  "IllegalPornography",
  "IllegalHacking",
  "ExtremeViolence",
  "PromotesHarm",
  "UnsolicitedSpam",
  "Raid",
  "SpamAbuse",
  "ScamsFraud",
  "Malware",
  "Harassment",
  "NoneSpecified",
];

const USER_REPORT_REASONS: API.UserReportReason[] = [
  "UnsolicitedSpam",
  "SpamAbuse",
  "InappropriateProfile",
  "Impersonation",
  "BanEvasion",
  "Underage",
  "NoneSpecified",
];

/**
 * Modal to report content
 */
export function ReportContentModal(props: DialogProps & Modals & { type: "report_content" }) {
  const { t } = useLingui();
  const { showError } = useModals();

  // a switch, not a lookup table: lingui's macro can't be indexed at runtime
  const label = (reason: API.ContentReportReason | API.UserReportReason) => {
    switch (reason) {
      case "Illegal":
        return t`Content breaks one or more laws`;
      case "IllegalGoods":
        return t`Drugs or illegal goods`;
      case "IllegalExtortion":
        return t`Extortion or blackmail`;
      case "IllegalPornography":
        return t`Revenge or underage pornography`;
      case "IllegalHacking":
        return t`Illegal hacking or cracking`;
      case "ExtremeViolence":
        return t`Extreme violence, gore or animal cruelty`;
      case "PromotesHarm":
        return t`Promotes harm`;
      case "UnsolicitedSpam":
        return t`Unsolicited advertising or spam`;
      case "Raid":
        return t`Raid or spam attack`;
      case "SpamAbuse":
        return t`Spam or similar platform abuse`;
      case "ScamsFraud":
        return t`Scams or fraud`;
      case "Malware":
        return t`Malware or phishing`;
      case "Harassment":
        return t`Harassment or cyberbullying`;
      case "InappropriateProfile":
        return t`User's profile has inappropriate content`;
      case "Impersonation":
        return t`Impersonation`;
      case "BanEvasion":
        return t`Ban evasion`;
      case "Underage":
        return t`Not of minimum age to use the platform`;
      default:
        return t`Other`;
    }
  };

  const [category, setCategory] = createSignal<string>("");
  const [detail, setDetail] = createSignal("");
  const [busy, setBusy] = createSignal(false);
  const [done, setDone] = createSignal(false);

  const reasons =
    // eslint-disable-next-line solid/reactivity
    props.target instanceof User ? USER_REPORT_REASONS : CONTENT_REPORT_REASONS;

  const needsDetail = () => category() === "NoneSpecified" && !detail().trim();
  const canSend = () => !!category() && !needsDetail() && !busy();

  async function onSubmit() {
    if (!canSend()) return;
    setBusy(true);
    try {
      await props.client.api.post("/safety/report", {
        content:
          props.target instanceof User
            ? {
                type: "User",
                id: props.target.id,
                report_reason: category() as API.UserReportReason,
                message_id: props.contextMessage?.id,
              }
            : props.target instanceof Server
              ? {
                  type: "Server",
                  id: props.target.id,
                  report_reason: category() as API.ContentReportReason,
                }
              : {
                  type: "Message",
                  id: props.target.id,
                  report_reason: category() as API.ContentReportReason,
                },
        additional_context: detail(),
      });
      setDone(true);
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={460}>
      <Sheet>
        <SheetHead
          icon="flag"
          tone="#e5484d"
          title={
            <Switch>
              <Match when={props.target instanceof User}>
                <Trans>Report this user</Trans>
              </Match>
              <Match when={props.target instanceof Server}>
                <Trans>Report this server</Trans>
              </Match>
              <Match when={props.target instanceof MessageI}>
                <Trans>Report this message</Trans>
              </Match>
            </Switch>
          }
          sub={<Trans>Reports are private. They won't know it was you.</Trans>}
          onClose={props.onClose}
        />

        <Show
          when={!done()}
          fallback={
            <Done>
              <span class="ok">
                <Symbol size={30} fill>
                  verified_user
                </Symbol>
              </span>
              <strong>
                <Trans>Thanks, we got it</Trans>
              </strong>
              <span>
                <Trans>Our team will look into it. You can also block them so you don't see them again.</Trans>
              </span>
              <button type="button" class="primary" onClick={props.onClose}>
                <Trans>Done</Trans>
              </button>
            </Done>
          }
        >
          <Target>
            {props.target instanceof User ? (
              <div class="who">
                <Avatar src={props.target.animatedAvatarURL} size={44} fallback={props.target.displayName} />
                <span>
                  <strong>{props.target.displayName}</strong>
                  <small>@{props.target.username}</small>
                </span>
              </div>
            ) : props.target instanceof Server ? (
              <div class="who">
                <Avatar
                  src={props.target.animatedIconURL}
                  fallback={<Initials input={props.target.name} />}
                  size={44}
                  shape="rounded-square"
                />
                <span>
                  <strong>{props.target.name}</strong>
                </span>
              </div>
            ) : (
              <div class="message">
                <Message message={props.target as never} />
              </div>
            )}
          </Target>

          <span class="label">
            <Trans>What's wrong?</Trans>
          </span>
          <Reasons role="radiogroup" aria-label={t`Reason for report`}>
            <For each={reasons}>
              {(value, i) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={category() === value}
                  data-on={category() === value ? "" : undefined}
                  style={{ "animation-delay": `${Math.min(i(), 10) * 25}ms` }}
                  onClick={() => setCategory(value)}
                >
                  <span class="dot">
                    <i />
                  </span>
                  {label(value)}
                </button>
              )}
            </For>
          </Reasons>

          <span class="label">
            <Show when={category() === "NoneSpecified"} fallback={<Trans>Anything else? (optional)</Trans>}>
              <Trans>Tell us what happened</Trans>
            </Show>
            <small>
              {detail().length}/{MAX_DETAIL}
            </small>
          </span>
          <label class="field" data-need={needsDetail() ? "" : undefined}>
            <textarea
              rows={3}
              maxLength={MAX_DETAIL}
              value={detail()}
              placeholder={t`Give us some detail`}
              onInput={(e) => setDetail(e.currentTarget.value)}
            />
          </label>

          <div class="foot">
            <button type="button" class="ghost" onClick={props.onClose}>
              <Trans>Cancel</Trans>
            </button>
            <span
              use:floating={{
                tooltip: !category()
                  ? { placement: "top", content: t`Pick a reason first` }
                  : needsDetail()
                    ? { placement: "top", content: t`Tell us a bit about it first` }
                    : undefined,
              }}
            >
              <button type="button" class="danger" disabled={!canSend()} onClick={onSubmit}>
                <Show when={busy()} fallback={<Symbol size={18}>flag</Symbol>}>
                  <i class="spin" />
                </Show>
                <Trans>Report</Trans>
              </button>
            </span>
          </div>
        </Show>
      </Sheet>
    </Dialog>
  );
}

const Target = styled("div", {
  base: {
    maxHeight: "180px",
    overflow: "hidden",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 3px 0 0 #e5484d, inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& .message": { padding: "4px 4px 8px", pointerEvents: "none", userSelect: "none" },
    "& .message > div": { marginTop: "0 !important" },
    "& .who": { display: "flex", alignItems: "center", gap: "12px", padding: "12px 14px" },
    "& .who > span": { display: "flex", flexDirection: "column", minWidth: 0 },
    "& .who strong": { fontSize: "15px", fontWeight: 800 },
    "& .who small": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
  },
});

const Reasons = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "6px",
    maxHeight: "220px",
    overflowY: "auto",
    padding: "2px",
    scrollbarWidth: "thin",
    "& button": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      minHeight: "44px",
      padding: "8px 12px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 700,
      lineHeight: 1.3,
      textAlign: "left",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      animation: "gangioRise 0.3s cubic-bezier(.2,.8,.2,1) backwards",
      transition: "background 0.15s, box-shadow 0.15s, transform 0.15s cubic-bezier(.34,1.56,.64,1)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)", transform: "translateY(-1px)" },
      "&:active": { transform: "scale(0.98)" },
    },
    "& button[data-on]": {
      background: "color-mix(in srgb, #e5484d 12%, var(--md-sys-color-surface-container-high))",
      boxShadow: "inset 0 0 0 1.5px #e5484d",
    },
    "& .dot": {
      display: "grid",
      placeItems: "center",
      width: "18px",
      height: "18px",
      flexShrink: 0,
      borderRadius: "50%",
      boxShadow: "inset 0 0 0 2px var(--md-sys-color-outline)",
      transition: "box-shadow 0.15s",
    },
    "& .dot i": { width: "8px", height: "8px", borderRadius: "50%", background: "#e5484d", transform: "scale(0)", transition: "transform 0.25s cubic-bezier(.34,1.56,.64,1)" },
    "& button[data-on] .dot": { boxShadow: "inset 0 0 0 2px #e5484d" },
    "& button[data-on] .dot i": { transform: "scale(1)" },
    "@media (max-width: 520px)": { gridTemplateColumns: "1fr" },
  },
});

const Done = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    padding: "8px 0 0",
    textAlign: "center",
    fontSize: "14px",
    color: "var(--md-sys-color-on-surface-variant)",
    "& .ok": {
      display: "grid",
      placeItems: "center",
      width: "60px",
      height: "60px",
      marginBottom: "6px",
      borderRadius: "50%",
      color: "#fff",
      background: "#10b981",
      animation: "gangioBadgePop 0.6s cubic-bezier(.2,.9,.3,1.3) both",
    },
    "& strong": { fontSize: "18px", fontWeight: 900, color: "var(--md-sys-color-on-surface)" },
    "& .primary": { width: "100%", marginTop: "14px" },
  },
});
