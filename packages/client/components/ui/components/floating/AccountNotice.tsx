import { Show } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { UserFlags } from "stoat.js";
import { Symbol } from "../utils/Symbol";

// Flags can also contain privacy preferences. Only platform actions count here.
export function accountAction(flags: number) {
  if (flags & UserFlags.Deleted) return "deleted";
  if (flags & UserFlags.Banned) return "banned";
  if (flags & UserFlags.Suspended) return "suspended";
  return undefined;
}

export function AccountNotice(props: { flags: number }) {
  const { t } = useLingui();
  const action = () => accountAction(props.flags);
  return (
    <Show when={action()}>
      <div role="status" style={{
        display: "flex", "align-items": "center", gap: "8px",
        "margin-top": "6px", padding: "9px 12px", "border-radius": "12px",
        "font-size": "13px", "font-weight": 600,
        color: action() === "deleted" ? "var(--md-sys-color-on-surface-variant)" : "var(--md-sys-color-error)",
        background: "color-mix(in srgb, currentColor 9%, transparent)",
      }}>
        <Symbol size={18}>{action() === "deleted" ? "person_off" : "block"}</Symbol>
        {action() === "deleted" ? t`This account has been deleted.`
          : action() === "banned" ? t`This account is banned from Gangio.`
          : t`This account is suspended.`}
      </div>
    </Show>
  );
}
