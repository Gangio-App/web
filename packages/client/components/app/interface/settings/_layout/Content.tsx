import { Accessor, JSX, Show } from "solid-js";

import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Breadcrumbs, IconButton, Text } from "@revolt/ui";

import MdClose from "@material-design-icons/svg/outlined/close.svg?component-solid";
import MdArrowBack from "@material-design-icons/svg/outlined/arrow_back.svg?component-solid";

import { SettingsList } from "..";
import { useSettingsNavigation } from "../Settings";

/**
 * Content portion of the settings menu
 */
export function SettingsContent(props: {
  onClose?: () => void;
  onBack?: () => void;
  children: JSX.Element;
  list: Accessor<SettingsList<unknown>>;
  title: (ctx: SettingsList<never>, key: string) => string;
  page: Accessor<string | undefined>;
}) {
  const { navigate } = useSettingsNavigation();

  return (
    <div
      use:scrollable={{
        class: base(),
      }}
    >
      <Show when={props.page()}>
        <InnerContent>
          <InnerColumn>
            <HeaderRow>
              <Show when={props.onBack}>
                <IconButton variant="standard" onPress={props.onBack}>
                  <MdArrowBack />
                </IconButton>
              </Show>
              <Text class="title" size="large">
                <Breadcrumbs
                  elements={props.page()!.split("/")}
                  renderElement={(key) =>
                    props.title(props.list() as SettingsList<never>, key)
                  }
                  navigate={(keys) => navigate(keys.join("/"))}
                />
              </Text>
            </HeaderRow>
            {props.children}
            <div class={css({ minHeight: "80px" })} />
          </InnerColumn>
        </InnerContent>
      </Show>
      <Show when={props.onClose}>
        <CloseAction>
          <IconButton variant="tonal" onPress={props.onClose}>
            <MdClose />
          </IconButton>
        </CloseAction>
      </Show>
    </div>
  );
}

/**
 * Base styles
 */
const base = cva({
  base: {
    minWidth: 0,
    flex: "1 1 800px",
    flexDirection: "row",
    display: "flex",
    height: "100%",
    minHeight: 0,
    background: "var(--md-sys-color-surface-container-low)",
    borderStartStartRadius: "16px",
    borderEndStartRadius: "16px",

    "@media (max-width: 768px)": {
      borderStartStartRadius: 0,
      borderEndStartRadius: 0,
    },

    "& > a": {
      textDecoration: "none",
    },
  },
});

/**
 * Settings pane
 */
const InnerContent = styled("div", {
  base: {
    gap: "13px",
    minWidth: 0,
    width: "100%",
    display: "flex",
    maxWidth: "760px",
    padding: "40px 36px",
    justifyContent: "stretch",
    zIndex: 1,

    "@media (max-width: 768px)": {
      maxWidth: "100%",
      padding: "0 12px 20px",
    },
  },
});

/**
 * Pane content column
 */
const InnerColumn = styled("div", {
  base: {
    width: "100%",
    gap: "var(--gap-md)",
    display: "flex",
    flexDirection: "column",
    marginBlockEnd: "80px",
  },
});

const HeaderRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: 0,

    // phones: stays on top with the way back, over the scrolling page
    "@media (max-width: 768px)": {
      position: "sticky",
      top: 0,
      zIndex: 5,
      gap: "4px",
      minHeight: "56px",
      margin: "0 -12px",
      padding: "0 56px 0 4px",
      background: "var(--md-sys-color-surface-container-low)",
    },
  },
});

/**
 * Positioning for close button
 */
const CloseAction = styled("div", {
  base: {
    flexGrow: 1,
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    alignSelf: "flex-start",
    padding: "20px 24px",
    visibility: "visible",
    position: "sticky",
    top: 0,

    "@media (max-width: 768px)": {
      position: "fixed",
      top: 0,
      right: 0,
      zIndex: 6,
      padding: "8px",
    },

    "&:after": {
      content: '"ESC"',
      marginTop: "4px",
      display: "flex",
      justifyContent: "center",
      width: "36px",
      fontWeight: 600,
      color: "var(--md-sys-color-on-surface)",
      fontSize: "0.75rem",

      "@media (max-width: 768px)": {
        display: "none",
      },
    },
  },
});
