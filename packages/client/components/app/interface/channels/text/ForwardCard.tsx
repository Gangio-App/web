import { For, Show, createMemo, createResource } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";
import { File, MessageEmbed } from "stoat.js";
import { decodeTime } from "ulid";

import { useNavigate } from "@solidjs/router";

import { useClient } from "@revolt/client";
import { forwardInfo } from "@revolt/common/lib/gangio";
import { useTime } from "@revolt/i18n";
import { Markdown } from "@revolt/markdown";
import { Attachment, Avatar, Embed, NameGlow } from "@revolt/ui";
import { picturesOf } from "@revolt/ui/components/features/messaging/elements/pictures";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * A message forwarded from another channel (a snapshot of the original)
 */
export function ForwardCard(props: { id: string }) {
  const client = useClient();
  const navigate = useNavigate();
  const dayjs = useTime();
  const [fwd] = createResource(() => props.id, forwardInfo);

  // the original upload itself, served from where it already is
  const files = createMemo(() =>
    (fwd()?.attachments ?? []).map(
      (a) => new File(client(), { ...a, metadata: a.metadata ?? { type: "File" } }),
    ),
  );
  const embeds = createMemo(() => (fwd()?.embeds ?? []).map((e) => MessageEmbed.from(client(), e)));

  /** Jump to the original when the viewer can see that channel */
  const canJump = () => {
    const src = fwd()?.source;
    return !!src && !!client().channels.get(src.channel);
  };
  const jump = () => {
    const f = fwd();
    if (!f?.source || !canJump()) return;
    const ch = client().channels.get(f.source.channel)!;
    navigate(`${ch.path}/${f.message}`);
  };

  const when = () => {
    const f = fwd();
    if (!f) return "";
    try {
      return dayjs(decodeTime(f.created)).calendar();
    } catch {
      return "";
    }
  };

  return (
    <Show
      when={fwd()}
      fallback={
        <Card>
          <span class="label">
            <Symbol size={15}>forward</Symbol>
            <Show when={!fwd.loading} fallback={<Trans>Loading…</Trans>}>
              <Trans>Forwarded message unavailable</Trans>
            </Show>
          </span>
        </Card>
      }
    >
      {(f) => (
        <Card>
          <span class="label">
            <Symbol size={15}>forward</Symbol>
            <Trans>Forwarded</Trans>
          </span>
          <div class="body">
            <Show when={f().author}>
              {(a) => (
                <div class="author">
                  <Avatar
                    size={20}
                    src={a().avatar ? `/autumn/avatars/${a().avatar}` : undefined}
                    fallback={a().display_name ?? a().username}
                  />
                  <strong>
                    <NameGlow userId={a().id ?? undefined}>{a().display_name ?? a().username}</NameGlow>
                  </strong>
                </div>
              )}
            </Show>
            <Show when={f().content}>
              <div class="content">
                <Markdown content={f().content} />
              </div>
            </Show>
            <Show when={files().length || embeds().length}>
              <div class="media">
                <For each={files()}>{(file) => <Attachment file={file} pictures={picturesOf(files(), embeds())} />}</For>
                <For each={embeds()}>{(embed) => <Embed embed={embed} pictures={picturesOf(files(), embeds())} />}</For>
              </div>
            </Show>
          </div>
          <div class="foot">
            <Show when={f().source}>
              {(src) => (
                <button class="src" disabled={!canJump()} onClick={jump}>
                  <Show
                    when={src().server}
                    fallback={<Trans>From a direct message</Trans>}
                  >
                    {(srv) => (
                      <>
                        <Show when={srv().icon}>
                          <img src={`/autumn/icons/${srv().icon}`} alt="" />
                        </Show>
                        {srv().name}
                        <Show when={src().name}> · #{src().name}</Show>
                      </>
                    )}
                  </Show>
                  <Show when={canJump()}>
                    <Symbol size={14}>arrow_outward</Symbol>
                  </Show>
                </button>
              )}
            </Show>
            <span>{when()}</span>
          </div>
        </Card>
      )}
    </Show>
  );
}

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    maxWidth: "520px",
    marginBlock: "2px",
    paddingInlineStart: "12px",
    borderInlineStart: "3px solid color-mix(in srgb, var(--md-sys-color-on-surface) 18%, transparent)",
    animation: "gangioFadeUp 0.25s ease-out both",

    "& .label": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12px",
      fontWeight: 600,
      fontStyle: "italic",
      color: "var(--md-sys-color-outline)",
    },
    "& .body": { display: "flex", flexDirection: "column", gap: "4px" },
    "& .author": { display: "flex", alignItems: "center", gap: "6px", fontSize: "13px" },
    "& .content": { wordBreak: "break-word" },
    "& .media": { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "6px", marginTop: "2px" },
    "& .foot": { display: "flex", alignItems: "center", gap: "8px", fontSize: "11.5px", color: "var(--md-sys-color-outline)" },
    "& .src": {
      display: "inline-flex",
      alignItems: "center",
      gap: "5px",
      padding: 0,
      border: "none",
      background: "none",
      font: "inherit",
      fontWeight: 600,
      color: "inherit",
      cursor: "pointer",
      _hover: { color: "var(--md-sys-color-on-surface)" },
      _disabled: { cursor: "default", _hover: { color: "inherit" } },
    },
    "& .src img": { width: "14px", height: "14px", borderRadius: "4px", objectFit: "cover" },
  },
});
