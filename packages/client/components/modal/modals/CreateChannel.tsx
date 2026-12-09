import { For, Show, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";

import { useNavigate } from "@revolt/routing";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

import { Chip, Choice, CreateSheet, FieldLabel, NameField } from "./CreateSheet";

/**
 * Modal to create a new server channel
 */
export function CreateChannelModal(
  props: DialogProps & Modals & { type: "create_channel" },
) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const { showError } = useModals();

  const [name, setName] = createSignal("");
  const [kind, setKind] = createSignal<"Text" | "Voice">("Text");
  const [category, setCategory] = createSignal<string | undefined>(
    // eslint-disable-next-line solid/reactivity
    props.category,
  );
  const [busy, setBusy] = createSignal(false);

  let input!: HTMLInputElement;
  onMount(() => setTimeout(() => input?.focus(), 50));

  const categories = () => props.server.categories ?? [];

  async function onSubmit() {
    setBusy(true);
    try {
      const channel = await props.server.createChannel({
        type: kind(),
        name: name().trim(),
      });

      // put it in the chosen category
      const target = category();
      if (target) {
        await props.server.edit({
          categories: categories().map((cat) => ({
            ...cat,
            channels:
              cat.id === target
                ? [...cat.channels.filter((id) => id !== channel.id), channel.id]
                : cat.channels.filter((id) => id !== channel.id),
          })),
        });
      }

      if (props.cb) {
        props.cb(channel);
      } else {
        navigate(`/server/${props.server.id}/channel/${channel.id}`);
      }

      props.onClose();
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog show={props.show} onClose={props.onClose} padding={24}>
      <CreateSheet
        icon={kind() === "Voice" ? "volume_up" : "tag"}
        title={<Trans>Create a channel</Trans>}
        subtitle={<Trans>in {props.server.name}</Trans>}
        submitText={<Trans>Create Channel</Trans>}
        canSubmit={!!name().trim()}
        busy={busy()}
        onCancel={props.onClose}
        onSubmit={onSubmit}
      >
        <div>
          <FieldLabel>
            <Trans>Channel type</Trans>
          </FieldLabel>
          <Types>
            <Choice type="button" data-on={kind() === "Text" ? "" : undefined} onClick={() => setKind("Text")}>
              <span class="tile">
                <Symbol size={22}>tag</Symbol>
              </span>
              <span class="text">
                <b>
                  <Trans>Text</Trans>
                </b>
                <span>
                  <Trans>Messages, images, GIFs and links</Trans>
                </span>
              </span>
              <span class="dot" />
            </Choice>
            <Choice type="button" data-on={kind() === "Voice" ? "" : undefined} onClick={() => setKind("Voice")}>
              <span class="tile">
                <Symbol size={22}>volume_up</Symbol>
              </span>
              <span class="text">
                <b>
                  <Trans>Voice</Trans>
                </b>
                <span>
                  <Trans>Hang out with voice, video and screen sharing</Trans>
                </span>
              </span>
              <span class="dot" />
            </Choice>
          </Types>
        </div>

        <div>
          <FieldLabel>
            <Trans>Channel name</Trans>
          </FieldLabel>
          <NameField>
            <Symbol size={20}>{kind() === "Voice" ? "volume_up" : "tag"}</Symbol>
            <input
              ref={input}
              value={name()}
              maxLength={32}
              placeholder={kind() === "Voice" ? t`Lounge` : t`new-channel`}
              onInput={(event) => setName(event.currentTarget.value)}
            />
            <span class="count">{32 - name().length}</span>
          </NameField>
        </div>

        <Show when={categories().length}>
          <div>
            <FieldLabel>
              <Trans>Category</Trans>
            </FieldLabel>
            <Chips>
              <Chip type="button" data-on={!category() ? "" : undefined} onClick={() => setCategory(undefined)}>
                <Trans>None</Trans>
              </Chip>
              <For each={categories()}>
                {(cat) => (
                  <Chip
                    type="button"
                    data-on={category() === cat.id ? "" : undefined}
                    onClick={() => setCategory(cat.id)}
                  >
                    {cat.title}
                  </Chip>
                )}
              </For>
            </Chips>
          </div>
        </Show>
      </CreateSheet>
    </Dialog>
  );
}

const Types = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Chips = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px",
    maxHeight: "112px",
    overflowY: "auto",
  },
});
