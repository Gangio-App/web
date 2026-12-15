import { For, Show, createSignal, onCleanup } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";
import { Sheet, SheetHead } from "./Sheet";

/** Timeout lengths, in seconds (the same choices Discord offers) */
const LENGTHS = [60, 5 * 60, 10 * 60, 60 * 60, 24 * 60 * 60, 7 * 24 * 60 * 60] as const;

/**
 * Time a member out: they can still read the server, but can't talk, react
 * or join voice until it runs out. Also removes a running timeout.
 */
export function TimeoutMemberModal(props: DialogProps & Modals & { type: "timeout_member" }) {
  const { t } = useLingui();
  const { showError } = useModals();
  const [length, setLength] = createSignal<number>(LENGTHS[2]);
  const [busy, setBusy] = createSignal(false);

  // tick so "ends in …" stays right while the dialog is open
  const [now, setNow] = createSignal(Date.now());
  const timer = setInterval(() => setNow(Date.now()), 1000);
  onCleanup(() => clearInterval(timer));

  const until = () => {
    const at = props.member.timeout;
    return at && at.getTime() > now() ? at : undefined;
  };

  function label(seconds: number) {
    switch (seconds) {
      case 60:
        return t`60 seconds`;
      case 300:
        return t`5 minutes`;
      case 600:
        return t`10 minutes`;
      case 3600:
        return t`1 hour`;
      case 86400:
        return t`1 day`;
      default:
        return t`1 week`;
    }
  }

  const left = () => {
    const ms = (until()?.getTime() ?? 0) - now();
    const m = Math.ceil(ms / 60000);
    if (m < 60) return t`${m} min left`;
    const h = Math.round(m / 60);
    if (h < 48) return t`${h} h left`;
    return t`${Math.round(h / 24)} days left`;
  };

  async function apply(remove: boolean) {
    setBusy(true);
    try {
      await props.member.edit(
        remove
          ? { remove: ["Timeout"] }
          : { timeout: new Date(Date.now() + length() * 1000).toISOString() },
      );
      props.onClose();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  const name = () => props.member.displayName ?? props.member.user?.displayName ?? props.member.user?.username;

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={460}>
      <Sheet>
        <SheetHead
          icon="timer"
          tone="#e5484d"
          title={<Trans>Time out {name()}</Trans>}
          sub={<Trans>They can still read, but can't send messages, react or talk in voice until it ends.</Trans>}
          onClose={props.onClose}
        />

        <Who>
          <Avatar src={props.member.animatedAvatarURL ?? props.member.user?.animatedAvatarURL} size={40} />
          <span>
            <strong>{name()}</strong>
            <small>@{props.member.user?.username}</small>
          </span>
          <Show when={until()}>
            <em>
              <Symbol size={16}>timer</Symbol>
              {left()}
            </em>
          </Show>
        </Who>

        <span class="label">
          <Show when={until()} fallback={<Trans>How long?</Trans>}>
            <Trans>Change it to</Trans>
          </Show>
        </span>
        <Lengths role="radiogroup" aria-label={t`Timeout length`}>
          <For each={LENGTHS}>
            {(value, i) => (
              <button
                type="button"
                role="radio"
                aria-checked={length() === value}
                data-on={length() === value ? "" : undefined}
                style={{ "animation-delay": `${i() * 25}ms` }}
                onClick={() => setLength(value)}
              >
                {label(value)}
              </button>
            )}
          </For>
        </Lengths>

        <div class="foot">
          <Show
            when={until()}
            fallback={
              <button type="button" class="ghost" onClick={props.onClose}>
                <Trans>Cancel</Trans>
              </button>
            }
          >
            <button type="button" class="ghost" disabled={busy()} onClick={() => apply(true)}>
              <Trans>Remove timeout</Trans>
            </button>
          </Show>
          <button type="button" class="danger" disabled={busy()} onClick={() => apply(false)}>
            <Show when={busy()} fallback={<Symbol size={18}>timer</Symbol>}>
              <i class="spin" />
            </Show>
            <Trans>Time out</Trans>
          </button>
        </div>
      </Sheet>
    </Dialog>
  );
}

const Who = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px 14px",
    borderRadius: "16px",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 3px 0 0 #e5484d, inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",
    "& > span": { display: "flex", flexDirection: "column", minWidth: 0, flex: 1 },
    "& strong": { fontSize: "15px", fontWeight: 800 },
    "& small": { fontSize: "12.5px", color: "var(--md-sys-color-on-surface-variant)" },
    "& em": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      padding: "4px 9px",
      borderRadius: "999px",
      fontStyle: "normal",
      fontSize: "12px",
      fontWeight: 800,
      color: "#e5484d",
      background: "color-mix(in srgb, #e5484d 14%, transparent)",
      whiteSpace: "nowrap",
    },
  },
});

const Lengths = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "6px",
    "& button": {
      minHeight: "44px",
      padding: "8px 10px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "13.5px",
      fontWeight: 700,
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      animation: "gangioRise 0.3s cubic-bezier(.2,.8,.2,1) backwards",
      transition: "background 0.15s, box-shadow 0.15s, transform 0.15s cubic-bezier(.34,1.56,.64,1)",
      _hover: { background: "var(--md-sys-color-surface-container-highest)", transform: "translateY(-1px)" },
      "&:active": { transform: "scale(0.97)" },
    },
    "& button[data-on]": {
      background: "color-mix(in srgb, #e5484d 12%, var(--md-sys-color-surface-container-high))",
      boxShadow: "inset 0 0 0 1.5px #e5484d",
    },
    "@media (max-width: 520px)": { gridTemplateColumns: "1fr 1fr" },
  },
});
