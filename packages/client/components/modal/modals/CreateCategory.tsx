import { createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { styled } from "styled-system/jsx";
import { ulid } from "ulid";

import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { useModals } from "..";
import { Modals } from "../types";

import { CreateSheet, FieldLabel, NameField } from "./CreateSheet";

/**
 * Modal to create a new category
 */
export function CreateCategoryModal(
  props: DialogProps & Modals & { type: "create_category" },
) {
  const { t } = useLingui();
  const { showError } = useModals();
  const [name, setName] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  let input!: HTMLInputElement;
  onMount(() => setTimeout(() => input?.focus(), 50));

  async function onSubmit() {
    setBusy(true);
    try {
      await props.server.edit({
        categories: [
          ...(props.server.categories ?? []),
          {
            id: ulid(),
            title: name().trim(),
            channels: [],
          },
        ],
      });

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
        icon="create_new_folder"
        title={<Trans>Create a category</Trans>}
        subtitle={<Trans>Group channels together in {props.server.name}</Trans>}
        submitText={<Trans>Create Category</Trans>}
        canSubmit={!!name().trim()}
        busy={busy()}
        onCancel={props.onClose}
        onSubmit={onSubmit}
      >
        <div>
          <FieldLabel>
            <Trans>Category name</Trans>
          </FieldLabel>
          <NameField>
            <Symbol size={20}>folder</Symbol>
            <input
              ref={input}
              value={name()}
              maxLength={32}
              placeholder={t`e.g. 🎮 Gaming`}
              onInput={(event) => setName(event.currentTarget.value)}
            />
            <span class="count">{32 - name().length}</span>
          </NameField>
        </div>

        <div>
          <FieldLabel>
            <Trans>Preview</Trans>
          </FieldLabel>
          <Preview>
            <div class="cat">
              <Symbol size={16}>expand_more</Symbol>
              <span class="title">{name().trim() || t`New category`}</span>
              <span class="line" />
            </div>
            <div class="rail">
              <div class="row">
                <Symbol size={18}>tag</Symbol>
                <span class="ph" style={{ width: "96px" }} />
              </div>
              <div class="row">
                <Symbol size={18}>volume_up</Symbol>
                <span class="ph" style={{ width: "64px" }} />
              </div>
            </div>
          </Preview>
        </div>
      </CreateSheet>
    </Dialog>
  );
}

/**
 * How the category will look in the channel list
 */
const Preview = styled("div", {
  base: {
    padding: "14px 12px",
    borderRadius: "14px",
    background: "var(--md-sys-color-surface-container-low)",
    boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--md-sys-color-on-surface) 6%, transparent)",

    "& .cat": {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "11.5px",
      fontWeight: 800,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
      color: "var(--md-sys-color-on-surface-variant)",
      "& .title": { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "70%" },
      "& .line": {
        flex: 1,
        height: "1px",
        marginLeft: "6px",
        background: "var(--md-sys-color-outline-variant)",
      },
    },
    "& .rail": {
      margin: "6px 0 0 7px",
      paddingLeft: "8px",
      borderLeft: "2px solid var(--md-sys-color-outline-variant)",
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
    "& .row": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      height: "30px",
      padding: "0 8px",
      borderRadius: "10px",
      color: "var(--md-sys-color-outline)",
    },
    "& .ph": {
      height: "8px",
      borderRadius: "4px",
      background: "var(--md-sys-color-outline-variant)",
    },
  },
});
