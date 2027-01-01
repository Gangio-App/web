import { badgePrefsFor, saveBadgePrefs } from "@revolt/ui/components/features/profiles/ProfileBadges";
import { RowButton } from "@revolt/app/interface/settings/_layout/Rows";
import { useState } from "@revolt/state";
import {StreamProgress} from "@revolt/common/lib/StreamBadge";
import { GiftProgress } from "@revolt/common/lib/ProfileDetails";
import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { BiSolidShield } from "solid-icons/bi";
import { styled } from "styled-system/jsx";

import {
  GENESIS_TIERS,
  genesisTierIcon,
  useGenesisTier,
  useGenesisTierName,
} from "@revolt/app/interface/GenesisIcon";
import { useClient } from "@revolt/client";
import { BOOSTER_STEPS, boosterFilter, boosterStep } from "@revolt/common/lib/gangio";
import { useNavigate } from "@revolt/routing";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";

export type BadgeInfo = {
  key: string;
  src: string;
  /** Draw the shield icon instead of an image */
  shield?: boolean;
  name: string;
  /** One line under the name: since when, or how it was earned */
  label: string;
  /** Extra line for the profile tooltip; the label is used when this is not set */
  tip?: string;
  about: string;
  /** Server booster: months boosted, for the tier ladder */
  streamSeconds?: number;
  gifts?: number;
  months?: number;
  /** Genesis: the tier held, 1 to 5 */
  genesisTier?: number;
  filter?: string;
};

/** Booster pink, as on the boost screens */
const BOOSTER = "244, 127, 255";
const BADGE = "167, 139, 250";

/**
 * Someone's badges, laid out like the shop's item dialog: the chosen badge
 * large on the left with the rest underneath, what it's for on the right and,
 * for the Server booster badge, the tier ladder.
 */
export function BadgesModal(props: DialogProps & Modals & { type: "badges"; editable?: boolean }) {
  const { t } = useLingui();
  const [selected, setSelected] = createSignal(props.selected);
  const badge = () => props.items.find((i) => i.key === selected()) ?? props.items[0];

  const tierLabel = (months: number) =>
    months === 0
      ? t`First day`
      : months === 1
        ? t`1 month`
        : months === 12
          ? t`1 year`
          : months === 24
            ? t`2 years`
            : t`${months} months`;
  const step = () => (badge()?.months !== undefined ? boosterStep(badge()!.months!) : -1);
  const next = () => (step() >= 0 ? BOOSTER_STEPS[step() + 1] : undefined);
  const client = useClient();
  const state = useState();
  const me = () => client().user?.id;
  const prefs = () => props.editable ? badgePrefsFor(me()) : undefined;
  const [saving,setSaving] = createSignal(false);
  const [failed,setFailed] = createSignal(false);
  const [dragging,setDragging] = createSignal("");
  const [target,setTarget] = createSignal("");
  const hidden = (key:string) => !!prefs()?.hidden.includes(key);
  const position = () => props.items.findIndex(item => item.key === badge()?.key);
  const locked = () => !prefs() || saving();
  async function persist(order:string[], hide:string[]) {
    const id = me();
    if (!props.editable || !id || locked()) return;
    setSaving(true);
    setFailed(false);
    try {
      await saveBadgePrefs(state.auth.getSession()?.token,id,{order,hidden:hide});
    } catch { setFailed(true); }
    finally { setSaving(false); }
  }
  function toggle() {
    const key = badge()?.key, pref = prefs();
    if (!key || !pref) return;
    void persist(pref.order,hidden(key) ? pref.hidden.filter(k => k !== key) : [...pref.hidden,key]);
  }
  function move(key:string, to:number) {
    const order = props.items.map(item => item.key);
    const from = order.indexOf(key);
    if (locked() || from < 0 || from === to || to < 0 || to >= order.length) return;
    order.splice(from,1);
    order.splice(to,0,key);
    setSelected(key);
    void persist([...order,...prefs()!.order.filter(k=>!order.includes(k))],prefs()!.hidden);
  }
  function endDrag() { setDragging(""); setTarget(""); }
  const navigate = useNavigate();
  const tierOf = useGenesisTier();
  const tierName = useGenesisTierName();
  const gTier = () => badge()?.genesisTier;
  const gNext = () => (gTier() ? GENESIS_TIERS[gTier()!] : undefined);
  const iAmGenesis = () => tierOf(client().user?.id) > 0;
  const hex = (h: string) => `${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)}`;
  const tint = () =>
    gTier() ? hex(GENESIS_TIERS[gTier()! - 1].colour) : badge()?.key === "booster" ? BOOSTER : BADGE;
  const monthsLabel = (m: number) => (m === 0 ? t`From day one` : m === 12 ? t`1 year` : t`${m} months`);

  const art = (item: BadgeInfo, size: number, filter?: string) => (
    <Show when={!item.shield} fallback={<BiSolidShield size={size} />}>
      <img src={item.src} width={size} height={size} style={{ filter: filter ?? item.filter }} alt="" />
    </Show>
  );

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={0} minWidth={0}>
      <Sheet style={{ "--rc": tint() }}>
        <Show when={badge()}>
          {(b) => (
            <>
              <div class="side">
                <div class="art">
                  {/* keyed so the pop plays again when switching badges */}
                  <Show when={b().key} keyed>
                    {() => <span class="pop">{art(b(), 132)}</span>}
                  </Show>
                </div>
                <div class="info">
                  <span class="chips">
                    <span class="chip">
                      <Symbol size={13} fill>
                        verified
                      </Symbol>
                      <Trans>Badge</Trans>
                    </span>
                    <Show when={step() >= 0}>
                      <span class="chip">
                        <i />
                        {tierLabel(BOOSTER_STEPS[step()])}
                      </span>
                    </Show>
                    <Show when={gTier()}>
                      <span class="chip">
                        <i />
                        {tierName(gTier()!)}
                      </span>
                    </Show>
                  </span>
                  <h2>{b().name}</h2>
                  <p>{b().label}</p>
                </div>
                <Show when={props.editable || props.items.length > 1}>
                  <div class="others">
                    <span>{props.editable ? t`Your badges` : t`${props.owner}'s badges`}</span>
                    <div class="grid">
                      <For each={props.items}>
                        {(item) => (
                          <button
                            type="button"
                            aria-label={hidden(item.key) ? t`Show ${item.name} on profile` : item.name}
                            aria-pressed={item.key===b().key}
                            draggable={!!props.editable && !locked()}
                            data-hidden={hidden(item.key) ? "" : undefined}
                            data-drop={target() === item.key ? "" : undefined}
                            onDragStart={e=>{
                              if (!props.editable || locked()) {e.preventDefault();return;}
                              setDragging(item.key);
                              e.dataTransfer?.setData("text/plain",item.key);
                            }}
                            onDragOver={e=>{
                              if (dragging()) {e.preventDefault();setTarget(item.key);}
                            }}
                            onDrop={e=>{
                              if (!dragging()) return;
                              e.preventDefault();
                              move(dragging(),props.items.indexOf(item));
                              endDrag();
                            }}
                            onDragEnd={endDrag}
                            use:floating={{ tooltip: { placement: "top", content: item.name } }}
                            data-active={item.key === b().key ? "" : undefined}
                            onClick={() => setSelected(item.key)}
                          >
                            {art(item, 30)}
                            <Show when={hidden(item.key)}><i><Symbol size={13}>visibility_off</Symbol></i></Show>
                          </button>
                        )}
                      </For>
                    </div>
                  </div>
                </Show>
              </div>

              <div class="main">
                <button type="button" class="close" aria-label={t`Close`} onClick={props.onClose}>
                  <Symbol size={18}>close</Symbol>
                </button>

                <Show when={props.editable}>
                  <div class="manage">
                    <div class="move-controls">
                      <RowButton type="button" disabled={locked()} onClick={toggle}
                        aria-label={hidden(b().key) ? t`Show ${b().name} on profile` : t`Hide ${b().name} on profile`}>
                        <Symbol size={17}>{hidden(b().key) ? "visibility" : "visibility_off"}</Symbol>
                        {hidden(b().key) ? t`Show ${b().name} on profile` : t`Hide`}
                      </RowButton>
                      <RowButton type="button" disabled={locked() || position() <= 0}
                        title={t`Move ${b().name} earlier`} aria-label={t`Move ${b().name} earlier`} onClick={()=>move(b().key,position()-1)}>
                        <Symbol size={18}>arrow_back</Symbol>
                      </RowButton>
                      <RowButton type="button" disabled={locked() || position() >= props.items.length-1}
                        title={t`Move ${b().name} later`} aria-label={t`Move ${b().name} later`} onClick={()=>move(b().key,position()+1)}>
                        <Symbol size={18}>arrow_forward</Symbol>
                      </RowButton>
                    </div>
                    <small role="status">{failed() ? t`Could not save. Try again.` : saving() ? t`Saving…` :
                      t`Drag a badge to change its place. Hide the ones you do not want others to see.`}</small>
                  </div>
                </Show>
                <section>
                  <h3>
                    <Trans>What it is for</Trans>
                  </h3>
                  <p>{b().about}</p>
                </section>
                <Show when={b().streamSeconds}><StreamProgress seconds={b().streamSeconds!} /></Show>
                <Show when={b().gifts}><GiftProgress compact count={b().gifts!} /></Show>

                <Show when={step() >= 0}>
                  <section>
                    <h3>
                      <Trans>How it climbs</Trans>
                    </h3>
                    <p>
                      {next() !== undefined
                        ? t`It climbs while a community stays boosted without a break. Next tier at ${tierLabel(next()!)}.`
                        : t`Top tier reached. Thank you for boosting!`}
                    </p>
                  </section>
                  <section>
                    <h3>{t`${props.owner}'s progress`}</h3>
                    <div class="ladder">
                      <For each={BOOSTER_STEPS}>
                        {(months, i) => (
                          <div
                            class="tier"
                            data-current={i() === step() ? "" : undefined}
                            data-locked={i() > step() ? "" : undefined}
                          >
                            <span class="tart">
                              {art(b(), 40, boosterFilter(months))}
                              <Show when={i() > step()}>
                                <span class="lock">
                                  <Symbol size={11} fill>
                                    lock
                                  </Symbol>
                                </span>
                              </Show>
                            </span>
                            <span>{tierLabel(months)}</span>
                          </div>
                        )}
                      </For>
                    </div>
                  </section>
                </Show>

                <Show when={gTier()}>
                  <section>
                    <h3>
                      <Trans>How it climbs</Trans>
                    </h3>
                    <p>
                      {gNext()
                        ? t`It changes colour the longer someone stays a Genesis member without a break. Next: ${tierName(gNext()!.tier)} at ${monthsLabel(gNext()!.months)}.`
                        : t`Gold, the top tier. A year or more of Genesis without a break.`}
                    </p>
                  </section>
                  <section>
                    <h3>{t`${props.owner}'s progress`}</h3>
                    <div class="ladder">
                      <For each={GENESIS_TIERS}>
                        {(tier, i) => (
                          <div
                            class="tier"
                            style={{ "--tc": hex(tier.colour), "animation-delay": `${i() * 60}ms` }}
                            data-current={tier.tier === gTier() ? "" : undefined}
                            data-locked={tier.tier > gTier()! ? "" : undefined}
                            use:floating={{
                              tooltip: {
                                placement: "top",
                                content:
                                  tier.tier < gTier()!
                                    ? t`Earned`
                                    : tier.tier === gTier()
                                      ? t`Current tier`
                                      : t`Unlocks at ${monthsLabel(tier.months)}`,
                              },
                            }}
                          >
                            <span class="tart">
                              <img src={genesisTierIcon(tier.tier)} width={40} height={40} alt="" />
                              <Show when={tier.tier > gTier()!}>
                                <span class="lock">
                                  <Symbol size={11} fill>
                                    lock
                                  </Symbol>
                                </span>
                              </Show>
                            </span>
                            <strong>{tierName(tier.tier)}</strong>
                            <span>{monthsLabel(tier.months)}</span>
                          </div>
                        )}
                      </For>
                    </div>
                  </section>
                  <div class="act">
                    <Show
                      when={iAmGenesis()}
                      fallback={
                        <button
                          type="button"
                          class="cta"
                          onClick={() => {
                            props.onClose();
                            navigate("/genesis");
                          }}
                        >
                          <img src={genesisTierIcon(1)} width={20} height={20} alt="" />
                          <Trans>Get Genesis and wear this too</Trans>
                        </button>
                      }
                    >
                      <span class="member">
                        <Symbol size={18} fill>
                          check_circle
                        </Symbol>
                        <Trans>You're a Genesis member</Trans>
                      </span>
                    </Show>
                  </div>
                </Show>
              </div>
            </>
          )}
        </Show>
      </Sheet>
    </Dialog>
  );
}

const Sheet = styled("div", {
  base: {
    display: "flex",
    width: "min(880px, 94vw)",
    height: "min(540px, 86vh)",
    overflow: "hidden",
    borderRadius: "28px",
    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface-container-low)",

    "& .side": {
      flex: "0 0 320px", overflowY:"auto",
      display: "flex",
      flexDirection: "column",
      padding: "24px",
      gap: "16px",
      background:
        "radial-gradient(80% 45% at 50% 22%, rgba(var(--rc), 0.22), transparent 70%), var(--md-sys-color-surface-container)",
    },
    "& .art": {
      flex: 1,
      display: "grid",
      placeItems: "center",
      minHeight: "140px",
      filter: "drop-shadow(0 14px 30px rgba(0,0,0,0.45))",
    },
    "& .pop": { display: "flex", animation: "gangioPop 0.45s ease-out" },
    "& .info": { display: "flex", flexDirection: "column", gap: "4px" },
    "& .chips": { display: "flex", gap: "6px", alignItems: "center" },
    "& .chip": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      padding: "3px 9px",
      borderRadius: "999px",
      fontSize: "11px",
      fontWeight: 700,
      background: "var(--md-sys-color-surface-container-high)",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& .chip i": { width: "6px", height: "6px", borderRadius: "50%", background: "rgb(var(--rc))" },
    "& h2": { margin: "4px 0 0", fontSize: "24px", fontWeight: 900, letterSpacing: "-0.01em" },
    "& .info p": { margin: 0, fontSize: "14px", color: "var(--md-sys-color-on-surface-variant)" },
    "& .others": { display: "flex", flexDirection: "column", gap: "8px" },
    "& .others > span": { fontSize: "12px", fontWeight: 800, color: "var(--md-sys-color-on-surface-variant)" },
    "& .grid": { display: "flex", flexWrap: "wrap", gap: "6px" },
    "& .grid button": {
      position:"relative",
      display: "grid",
      placeItems: "center",
      width: "44px",
      height: "44px",
      padding: 0,
      border: "1.5px solid transparent",
      borderRadius: "12px",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface)",
      background: "var(--md-sys-color-surface-container-high)",
      transition: "background 0.15s, border-color 0.15s",
      _hover: { background: "var(--md-sys-color-surface-container-highest)" },
    },
    "& .grid button[draggable=true]": {cursor:"grab"},
    "& .grid button > *": {pointerEvents:"none"},
    "& .grid button[data-hidden] > :first-child": {opacity:0.36},
    "& .grid button i": {position:"absolute",bottom:"1px",right:"1px",display:"grid",background:"var(--md-sys-color-surface-container)",borderRadius:"6px",padding:"2px"},
    "& .grid button[data-drop]": {outline:"2px solid var(--md-sys-color-primary)"},
    "& .manage": {display:"grid",gap:"10px",paddingRight:"24px"},
    "& .manage small": {color:"var(--md-sys-color-on-surface-variant)",lineHeight:1.45},
    "& .move-controls": {display:"flex",gap:"6px",flexWrap:"wrap"},
    "& .move-controls button": {padding:"0 10px"},
    "& .grid button[data-active]": { borderColor: "rgb(var(--rc))", background: "rgba(var(--rc), 0.16)" },

    "& .main": {
      position: "relative",
      flex: 1,
      minWidth: 0,
      overflowY: "auto",
      padding: "28px 28px 24px",
      display: "flex",
      flexDirection: "column",
      gap: "22px",
    },
    "& .close": {
      position: "absolute",
      top: "14px",
      right: "14px",
      display: "grid",
      placeItems: "center",
      width: "34px",
      height: "34px",
      border: "none",
      borderRadius: "50%",
      cursor: "pointer",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-high)",
      _hover: { color: "var(--md-sys-color-on-surface)" },
    },
    "& section": { display: "flex", flexDirection: "column", gap: "6px", paddingRight: "36px" },
    "& h3": {
      margin: 0,
      fontSize: "12px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
    },
    "& section p": { margin: 0, fontSize: "15px", lineHeight: 1.5 },
    "& .ladder": {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fill, minmax(92px, 1fr))",
      gap: "8px",
      marginTop: "4px",
    },
    "& .tier": {
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "6px",
      padding: "12px 4px 10px",
      borderRadius: "14px",
      border: "1.5px solid transparent",
      fontSize: "12px",
      fontWeight: 700,
      background: "var(--md-sys-color-surface-container)",
    },
    "& .tier[data-current]": { borderColor: "rgb(var(--rc))", background: "rgba(var(--rc), 0.14)" },
    "& .tier[style*='--tc']": {
      animation: "gangioRise 0.45s cubic-bezier(.2,.8,.2,1) backwards",
      transition: "transform 0.2s cubic-bezier(.34,1.56,.64,1), background 0.15s",
      _hover: { transform: "translateY(-3px)" },
    },
    "& .tier[style*='--tc'][data-current]": { borderColor: "rgb(var(--tc))", background: "rgba(var(--tc), 0.14)" },
    "& .tier strong": { fontSize: "13px", fontWeight: 800 },
    "& .tier span:last-child:not(.tart)": { fontSize: "11.5px", fontWeight: 600, color: "var(--md-sys-color-on-surface-variant)" },
    "& .tier img": { transition: "transform 0.3s cubic-bezier(.34,1.56,.64,1)" },
    "& .tier:hover img": { transform: "scale(1.1) rotate(-6deg)" },
    "& .act": { marginTop: "auto", display: "flex" },
    "& .cta": {
      display: "inline-flex",
      alignItems: "center",
      gap: "10px",
      height: "44px",
      padding: "0 18px",
      border: "none",
      borderRadius: "12px",
      cursor: "pointer",
      font: "inherit",
      fontSize: "14.5px",
      fontWeight: 800,
      color: "#fff",
      background: "#7C5CFF",
      transition: "transform 0.15s cubic-bezier(.34,1.56,.64,1), filter 0.15s",
      _hover: { filter: "brightness(1.1)", transform: "translateY(-1px)" },
      _active: { transform: "scale(0.97)" },
    },
    "& .cta img": { borderRadius: "6px" },
    "& .member": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "10px 14px",
      borderRadius: "12px",
      fontSize: "14px",
      fontWeight: 800,
      color: "#10b981",
      background: "color-mix(in srgb, #10b981 12%, transparent)",
    },
    "& .tier[data-locked]": { color: "var(--md-sys-color-on-surface-variant)" },
    "& .tier[data-locked] img": { opacity: 0.4 },
    "& .tart": { position: "relative", display: "flex" },
    "& .lock": {
      position: "absolute",
      right: "-6px",
      bottom: "-4px",
      width: "18px",
      height: "18px",
      borderRadius: "50%",
      display: "grid",
      placeItems: "center",
      color: "var(--md-sys-color-on-surface-variant)",
      background: "var(--md-sys-color-surface-container-highest)",
    },

    "@media (max-width: 760px)": {
      flexDirection: "column",
      height: "auto",
      maxHeight: "90vh",
      overflowY: "auto",
      "& .main": { flex: "none", overflowY: "visible", padding: "18px" },
      "& .side": { flex: "none" },
      "& .art": { minHeight: "120px" },
    },
  },
});
