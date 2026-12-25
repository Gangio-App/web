import { Show, createEffect, createSignal, onCleanup } from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { GangCoin } from "@revolt/app/interface/GangCoin";
import { RARITY_RGB, ShopItemPreview } from "@revolt/app/interface/ShopItemPreview";
import { useClient } from "@revolt/client";
import {
  GIFT_MESSAGE,
  activeShopGift as activeGift,
  claimGift,
  giftInfo,
  refreshFrames,
  refreshNames,
  setActiveShopGift as setActiveGift,
} from "@revolt/common/lib/gangio";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { GiftConfetti } from "./GenesisGiftPopup";

const [dismissedIds, setDismissedIds] = createSignal<string[]>([]);

/**
 * Global host that displays a celebratory Gang Shop unboxing popup when
 * a friend sends you a gift in real time or when you claim a gift card.
 */
export function ShopGiftPopupHost() {
  const { t } = useLingui();
  const state = useState();
  const client = useClient();
  const navigate = useNavigate();
  const token = () => state.auth.getSession()?.token;

  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<string>();

  createEffect(() => {
    const tk = token();
    const cl = client();
    const meId = cl?.user?.id;
    if (!tk || !meId) return;

    const onMsg = async (msg: { content?: string; authorId?: string }) => {
      if (msg.authorId === meId || !msg.content) return;
      const m = msg.content.match(GIFT_MESSAGE);
      if (!m || activeGift()) return;
      const id = m[1];
      if (dismissedIds().includes(id)) return;
      try {
        const g = await giftInfo(tk, id);
        if (g.mine && g.status === "pending") {
          setError(undefined);
          setActiveGift(g);
        }
      } catch {
        // ignore
      }
    };

    cl.on("message", onMsg as never);
    onCleanup(() => cl.off("message", onMsg as never));
  });

  async function claim() {
    const g = activeGift();
    if (!g || busy() || g.status !== "pending") return;
    setBusy(true);
    setError(undefined);
    try {
      await claimGift(token(), g.id);
      refreshFrames();
      refreshNames();
      setActiveGift({ ...g, status: "claimed" });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function close() {
    const g = activeGift();
    if (g) setDismissedIds((ids) => [...ids, g.id]);
    setActiveGift(undefined);
    setError(undefined);
  }

  const senderUser = () => {
    const id = activeGift()?.from;
    return id ? client().users.get(id) : undefined;
  };

  return (
    <Show when={activeGift()}>
      {(g) => {
        const rc = () => RARITY_RGB[g().item?.rarity ?? "epic"] ?? RARITY_RGB.epic;
        const senderName = () => {
          const u = senderUser();
          return u?.displayName ?? u?.username ?? t`Someone`;
        };
        const fromText = () => {
          const name = senderName();
          return t`${name} sent you a gift`;
        };
        const coinsText = (n: number) => {
          const amount = n.toLocaleString();
          return t`${amount} Gang Coins`;
        };
        const claimed = () => g().status === "claimed";

        return (
          <Portal>
            <Overlay onClick={(e) => e.target === e.currentTarget && close()}>
              <style>{POPUP_CSS}</style>
              <GiftConfetti />
              <Card style={{ "--rc": rc() }} role="dialog" aria-modal="true">
                <Glow />
                <button class="close" type="button" aria-label={t`Close`} onClick={close}>
                  <Symbol size={18}>close</Symbol>
                </button>

                <SenderPill>
                  <Avatar
                    size={24}
                    src={senderUser()?.animatedAvatarURL}
                    fallback={senderName()}
                  />
                  <span>{fromText()}</span>
                </SenderPill>

                <Stage>
                  <Sparkles aria-hidden="true">
                    <span class="sp s1">✦</span>
                    <span class="sp s2">✦</span>
                    <span class="sp s3">✦</span>
                    <span class="sp s4">✦</span>
                  </Sparkles>
                  <div class="ring" />
                  <div class="item">
                    <Show
                      when={g().item}
                      fallback={<GangCoin size={88} />}
                    >
                      {(item) => (
                        <ShopItemPreview
                          item={item()}
                          user={{
                            animatedAvatarURL: client().user?.animatedAvatarURL,
                            displayName: client().user?.displayName,
                          }}
                          size="lg"
                        />
                      )}
                    </Show>
                  </div>
                </Stage>

                <Title>
                  {g().coins ? coinsText(g().coins!) : (g().bundle?.name ?? g().item?.name)}
                </Title>

                <Show when={g().item?.rarity}>
                  <RarityPill>{g().item!.rarity}</RarityPill>
                </Show>

                <Show when={error()}>
                  <ErrorText>{error()}</ErrorText>
                </Show>

                <Actions>
                  <Show
                    when={!claimed()}
                    fallback={
                      <>
                        <StatusPill>
                          <Symbol size={16} fill>check_circle</Symbol>
                          <Trans>Claimed</Trans>
                        </StatusPill>
                        <div class="row">
                          <Show when={!g().coins}>
                            <SecondaryButton
                              type="button"
                              onClick={() => {
                                close();
                                navigate("/shop");
                              }}
                            >
                              <Trans>Gang Shop</Trans>
                            </SecondaryButton>
                          </Show>
                          <PrimaryButton type="button" onClick={close}>
                            <Trans>Done</Trans>
                          </PrimaryButton>
                        </div>
                      </>
                    }
                  >
                    <PrimaryButton type="button" disabled={busy()} onClick={claim}>
                      <Symbol size={18} fill>redeem</Symbol>
                      <Trans>Claim</Trans>
                    </PrimaryButton>
                  </Show>
                </Actions>
              </Card>
            </Overlay>
          </Portal>
        );
      }}
    </Show>
  );
}

const POPUP_CSS = `
@keyframes shopGiftPopIn { from { opacity: 0; transform: scale(0.92) translateY(14px); } to { opacity: 1; transform: scale(1) translateY(0); } }
@keyframes shopGiftFloat { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
@keyframes shopGiftTwinkle { 0%, 100% { opacity: 0.35; transform: scale(0.8) rotate(0deg); } 50% { opacity: 1; transform: scale(1.18) rotate(22deg); } }
@keyframes shopGiftPulse { 0%, 100% { transform: scale(0.96); opacity: 0.55; } 50% { transform: scale(1.06); opacity: 0.9; } }
`;

const Overlay = styled("div", {
  base: {
    position: "fixed",
    inset: 0,
    zIndex: 9998,
    display: "grid",
    placeItems: "center",
    padding: "20px",
    background: "rgba(6, 7, 12, 0.78)",
    backdropFilter: "blur(10px)",
    "& .confetti": {
      position: "fixed",
      inset: 0,
      pointerEvents: "none",
      zIndex: 0,
    },
  },
});

const Card = styled("div", {
  base: {
    position: "relative",
    zIndex: 1,
    width: "min(430px, 100%)",
    padding: "28px 26px 26px",
    borderRadius: "26px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "14px",
    overflow: "hidden",
    color: "var(--md-sys-color-on-surface)",
    background:
      "linear-gradient(180deg, rgba(28, 30, 44, 0.96) 0%, rgba(16, 17, 26, 0.98) 100%)",
    boxShadow:
      "0 28px 70px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(var(--rc), 0.38)",
    animation: "shopGiftPopIn 0.38s cubic-bezier(0.22, 1, 0.36, 1)",
    "& .close": {
      position: "absolute",
      top: "14px",
      right: "14px",
      width: "32px",
      height: "32px",
      borderRadius: "50%",
      border: "none",
      display: "grid",
      placeItems: "center",
      cursor: "pointer",
      color: "rgba(255,255,255,0.7)",
      background: "rgba(255,255,255,0.08)",
      _hover: { color: "#fff", background: "rgba(255,255,255,0.16)" },
    },
  },
});

const Glow = styled("div", {
  base: {
    position: "absolute",
    top: "-60px",
    left: "50%",
    transform: "translateX(-50%)",
    width: "340px",
    height: "240px",
    pointerEvents: "none",
    background:
      "radial-gradient(circle, rgba(var(--rc), 0.36) 0%, rgba(var(--rc), 0.08) 48%, transparent 72%)",
  },
});

const SenderPill = styled("div", {
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    padding: "5px 12px 5px 6px",
    borderRadius: "999px",
    fontSize: "13px",
    fontWeight: 700,
    color: "rgba(255,255,255,0.92)",
    background: "rgba(255,255,255,0.08)",
    boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.1)",
  },
});

const Stage = styled("div", {
  base: {
    position: "relative",
    width: "100%",
    minHeight: "152px",
    display: "grid",
    placeItems: "center",
    marginBlock: "4px",
    "& .ring": {
      position: "absolute",
      width: "148px",
      height: "148px",
      borderRadius: "50%",
      background:
        "radial-gradient(circle, rgba(var(--rc), 0.28) 0%, rgba(var(--rc), 0.06) 56%, transparent 72%)",
      boxShadow: "0 0 42px rgba(var(--rc), 0.28)",
      animation: "shopGiftPulse 2.8s ease-in-out infinite",
    },
    "& .item": {
      position: "relative",
      zIndex: 1,
      display: "grid",
      placeItems: "center",
      animation: "shopGiftFloat 3.2s ease-in-out infinite",
    },
  },
});

const Sparkles = styled("div", {
  base: {
    position: "absolute",
    inset: 0,
    pointerEvents: "none",
    "& .sp": {
      position: "absolute",
      color: "rgb(var(--rc))",
      textShadow: "0 0 10px rgba(var(--rc), 0.9)",
      animation: "shopGiftTwinkle 2.1s ease-in-out infinite",
    },
    "& .s1": { top: "14px", left: "22%", fontSize: "16px", animationDelay: "0s" },
    "& .s2": { top: "24px", right: "20%", fontSize: "13px", animationDelay: "0.45s" },
    "& .s3": { bottom: "18px", left: "24%", fontSize: "12px", animationDelay: "0.9s" },
    "& .s4": { bottom: "14px", right: "22%", fontSize: "18px", animationDelay: "1.35s" },
  },
});

const Title = styled("h2", {
  base: {
    margin: 0,
    fontSize: "24px",
    fontWeight: 900,
    letterSpacing: "-0.02em",
    lineHeight: 1.2,
  },
});

const RarityPill = styled("span", {
  base: {
    padding: "3px 10px",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: 800,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "rgb(var(--rc))",
    background: "rgba(var(--rc), 0.14)",
    boxShadow: "inset 0 0 0 1px rgba(var(--rc), 0.34)",
  },
});

const ErrorText = styled("div", {
  base: { fontSize: "13px", fontWeight: 600, color: "var(--md-sys-color-error)" },
});

const Actions = styled("div", {
  base: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    marginTop: "4px",
    "& .row": {
      display: "flex",
      gap: "10px",
      width: "100%",
      justifyContent: "center",
    },
  },
});

const StatusPill = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    padding: "6px 14px",
    borderRadius: "999px",
    fontSize: "13px",
    fontWeight: 800,
    color: "#34d399",
    background: "rgba(16, 185, 129, 0.16)",
    boxShadow: "inset 0 0 0 1px rgba(16, 185, 129, 0.32)",
  },
});

const PrimaryButton = styled("button", {
  base: {
    flex: 1,
    maxWidth: "240px",
    height: "44px",
    padding: "0 22px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    fontSize: "15px",
    fontWeight: 800,
    color: "#fff",
    background: "linear-gradient(135deg, #7c5cff 0%, #a855f7 100%)",
    boxShadow: "0 8px 22px rgba(124, 92, 255, 0.38)",
    transition: "transform 0.15s, filter 0.15s",
    _hover: { transform: "translateY(-1px)", filter: "brightness(1.08)" },
    _disabled: { opacity: 0.6, cursor: "default", transform: "none" },
  },
});

const SecondaryButton = styled("button", {
  base: {
    height: "44px",
    padding: "0 20px",
    borderRadius: "999px",
    border: "none",
    cursor: "pointer",
    fontSize: "14px",
    fontWeight: 700,
    color: "var(--md-sys-color-on-surface)",
    background: "rgba(255,255,255,0.09)",
    _hover: { background: "rgba(255,255,255,0.16)" },
  },
});
