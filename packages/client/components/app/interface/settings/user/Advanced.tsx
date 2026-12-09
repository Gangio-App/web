import { For, createSignal } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";

import { useState } from "@revolt/state";
import {
  AVAILABLE_EXPERIMENTS,
  EXPERIMENTS,
} from "@revolt/state/stores/Experiments";
import {
  CategoryButton,
  CategoryButtonGroup,
  Checkbox,
  Column,
} from "@revolt/ui";

import { setClassicSettings, useClassicSettings } from "../_layout/Sidebar";

/**
 * Advanced settings
 */
export default function AdvancedSettings() {
  const state = useState();
  const [classic, setClassic] = createSignal(useClassicSettings());

  return (
    <Column gap="xl">
      <Column>
        <Checkbox
          checked={state.settings.getValue("appearance:compact_mode")}
          onChange={(e) =>
            state.settings.setValue(
              "appearance:compact_mode",
              e.currentTarget.checked,
            )
          }
        >
          Compact mode
        </Checkbox>
        <Checkbox
          checked={state.settings.getValue("advanced:copy_id")}
          onChange={(e) =>
            state.settings.setValue("advanced:copy_id", e.currentTarget.checked)
          }
        >
          Show 'copy ID' in context menus
        </Checkbox>
        <Checkbox
          checked={classic()}
          onChange={(e) => {
            setClassic(e.currentTarget.checked);
            setClassicSettings(e.currentTarget.checked);
          }}
        >
          <Trans>Use the classic settings sidebar (applies next time you open settings)</Trans>
        </Checkbox>
      </Column>
      <CategoryButtonGroup>
        <For each={AVAILABLE_EXPERIMENTS}>
          {(key) => (
            <CategoryButton
              action={
                <Checkbox
                  checked={state.experiments.isEnabled(key)}
                  onChange={(event) =>
                    state.experiments.setEnabled(
                      key,
                      event.currentTarget.checked,
                    )
                  }
                />
              }
              description={EXPERIMENTS[key].description}
              onClick={() => void 0}
            >
              {EXPERIMENTS[key].title}
            </CategoryButton>
          )}
        </For>
      </CategoryButtonGroup>
    </Column>
  );
}
