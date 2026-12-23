import { JSXElement, Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui-solid/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";
import { LAYOUT_SECTIONS } from "@revolt/state/stores/Layout";
import { Button, Checkbox, CircularProgress, Text, iconSize } from "@revolt/ui";

import MdWarning from "@material-design-icons/svg/round/warning.svg?component-solid";

type GeoBlock = {
  countryCode: string;
  isAgeRestrictedGeo: boolean;
};

interface Props {
  enabled: boolean;
  contentId: string;
  contentName: string;
  contentType: "channel";
  children: JSXElement;
}

/**
 * Age gate filter for any content
 *
 * The check is only created where it applies: set up for every channel, its
 * cancelled query kept each closed page in memory.
 *
 * No Suspense around the content: it would swap the whole chat for a spinner
 * whenever anything inside it loads (GIFs, polls, gifts), as if the page
 * refreshed.
 */
export function AgeGate(props: Props) {
  return (
    <Show when={props.enabled} fallback={props.children}>
      <Gate {...props} />
    </Show>
  );
}

function Gate(props: Props) {
  const state = useState();

  const confirmed = () =>
    state.layout.getSectionState(LAYOUT_SECTIONS.MATURE, false);
  const allowed = () =>
    state.layout.getSectionState(props.contentId + "-nsfw", false);

  const geoQuery = useQuery(() => ({
    queryKey: ["geoblock"],
    queryFn: async (): Promise<GeoBlock> => {
      const response = await fetch("/api/geoblock");
      if (!response.ok) {
        throw new Error("Failed to fetch geo data");
      }
      return response.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    retry: false,
    throwOnError: false,
  }));

  return (
    <Switch fallback={props.children}>
      <Match when={geoQuery.isLoading}>
        <CircularProgress />
      </Match>
      <Match
        when={
          geoQuery.isError ||
          !geoQuery.data ||
          geoQuery.data.isAgeRestrictedGeo
        }
      >
        <Base>
          <MdWarning {...iconSize("8em")} />
          <Text class="headline" size="large">
            {props.contentName}
          </Text>

          <Text class="body" size="large">
            {geoQuery.data?.countryCode == "GB" ? (
              <Trans>
                This channel is not available in your region while we review
                options on legal compliance.
              </Trans>
            ) : (
              <Trans>This content is not available in your region.</Trans>
            )}
          </Text>

          <Button variant="text" onPress={() => history.back()}>
            <Trans>Back</Trans>
          </Button>
        </Base>
      </Match>
      <Match when={!confirmed() || !allowed()}>
        <Base>
          <MdWarning {...iconSize("8em")} />
          <Text class="headline" size="large">
            {props.contentName}
          </Text>

          <Text class="body" size="large">
            <Trans>This channel is marked as mature.</Trans>
          </Text>

          <Confirmation>
            <Checkbox
              checked={state.layout.getSectionState(
                LAYOUT_SECTIONS.MATURE,
                false,
              )}
              onChange={() =>
                state.layout.toggleSectionState(LAYOUT_SECTIONS.MATURE, false)
              }
            />
            <Text class="body" size="large">
              <Trans>I confirm that I am at least 18 years old.</Trans>
            </Text>
          </Confirmation>

          <Actions>
            <Button variant="text" onPress={() => history.back()}>
              <Trans>Back</Trans>
            </Button>
            <Button
              variant="filled"
              onPress={() =>
                confirmed() &&
                state.layout.setSectionState(props.contentId + "-nsfw", true)
              }
            >
              <Trans>Enter Channel</Trans>
            </Button>
          </Actions>
        </Base>
      </Match>
    </Switch>
  );
}

const Base = styled("div", {
  base: {
    height: "100%",

    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "var(--gap-lg)",
    userSelect: "none",
    overflowY: "auto",
    color: "var(--md-sys-color-on-surface)",

    "& svg": {
      // TODO
      fill: "orange",
    },

    gap: "var(--gap-md)",
  },
});

const Confirmation = styled("label", {
  base: {
    display: "flex",
    gap: "var(--gap-sm)",
    alignItems: "center",
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    marginTop: "var(--gap-lg)",
    gap: "var(--gap-lg)",
  },
});
