import { For, Show } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";
import { Avatar, Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

type Row = { name: string; handle?: string; image?: string; open: () => void };

export function MutualList<T>(props: DialogProps & {
  title: string;
  friends?: boolean;
  items: T[];
  row: (item:T) => Row;
}) {
  const { t } = useLingui();
  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={416}>
      <Sheet aria-label={props.title}>
        <header>
          <span class="glyph"><Symbol size={22}>{props.friends ? "group" : "dns"}</Symbol></span>
          <h2>{props.title}</h2>
          <span class="count">{props.items.length}</span>
          <button type="button" class="dismiss" aria-label={t`Close`} onClick={props.onClose}>
            <Symbol size={20}>close</Symbol>
          </button>
        </header>
        <div class="rows">
          <For each={props.items}>{item => {
            const row = () => props.row(item);
            return (
              <button type="button" class="entry" onClick={() => row().open()}>
                <Avatar size={40} src={row().image} fallback={row().name} />
                <span class="info">
                  <strong>{row().name}</strong>
                  <Show when={row().handle}><small>@{row().handle}</small></Show>
                </span>
                <Symbol size={19}>chevron_right</Symbol>
              </button>
            );
          }}</For>
        </div>
      </Sheet>
    </Dialog>
  );
}

const Sheet = styled("section", {base:{
  width:"min(416px, 94vw)", background:"var(--md-sys-color-surface-container-low)",
  color:"var(--md-sys-color-on-surface)", borderRadius:"26px", overflow:"hidden",
  "& header":{display:"flex",alignItems:"center",gap:"10px",padding:"18px",borderBottom:"1px solid var(--gangio-divider)",background:"linear-gradient(115deg,#845cff1f,transparent)"},
  "& h2":{fontSize:"18px",lineHeight:"1.2",fontWeight:750,margin:0,overflowWrap:"anywhere"},
  "& .glyph, & .count":{display:"grid",placeItems:"center",background:"#8968ff24",color:"var(--md-sys-color-primary)",borderRadius:"12px",flexShrink:0},
  "& .glyph":{width:"36px",height:"36px"},
  "& .count":{padding:"2px 9px",fontSize:"13px",fontWeight:700},
  "& button":{display:"flex",alignItems:"center",cursor:"pointer",color:"inherit",background:"transparent",border:0,borderRadius:"14px",transition:"background .16s",_hover:{background:"var(--gangio-row-selected)"},_focusVisible:{outline:"2px solid var(--md-sys-color-primary)",outlineOffset:"-2px"}},
  "& .dismiss":{marginLeft:"auto",padding:"8px",color:"var(--md-sys-color-on-surface-variant)"},
  "& .rows":{padding:"8px",maxHeight:"min(54dvh, 420px)",overflowY:"auto",overscrollBehavior:"contain"},
  "& .entry":{padding:"10px 12px",width:"100%",gap:"12px",textAlign:"left"},
  "& .info":{display:"grid",minWidth:0,flex:1,fontSize:"15px",lineHeight:"1.4"},
  "& strong, & small":{whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"},
  "& small, & .entry > :last-child":{color:"var(--md-sys-color-on-surface-variant)"},
}});
