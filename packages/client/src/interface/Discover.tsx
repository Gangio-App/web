import "./directory.css";
import { For, Match, Show, Switch, createEffect, createSignal, untrack, createMemo } from "solid-js";

import { PublicChannelInvite } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { CONFIGURATION } from "@revolt/common";
import { iconSize, Button, Column, Header, Text, main } from "@revolt/ui";
import MdExplore from "@material-design-icons/svg/filled/explore.svg?component-solid";
import { BiRegularCheckCircle, BiSolidCheckCircle } from "solid-icons/bi";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useLocation, useNavigate } from "@revolt/routing";

export function Discover() {
  const client = useClient();
  // Gangio directory endpoints are outside the generated Stoat API schema.
  const directory = () => client().api as unknown as {
    get(path: "/discover/servers" | "/discover/bots", params: {
      query?: string; page: number; limit: number;
    }): Promise<unknown>;
  };
  const navigate = useNavigate();
  const { openModal, showError } = useModals();
  const location = useLocation();
  const { t } = useLingui();

  const [query, setQuery] = createSignal("");
  const [results, setResults] = createSignal<DiscoverServer[]>([]);
  const [botResults, setBotResults] = createSignal<DiscoverBot[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<string | undefined>();
  const [page, setPage] = createSignal(1);
  const [total, setTotal] = createSignal<number | undefined>();

  const limit = 25;
  const [sort, setSort] = createSignal("recommended");
  const [submitted, setSubmitted] = createSignal("");
  const bots = () => location.pathname === "/discover/bots";
  const sorted = createMemo(() => {
    const list = [...results()];
    if (sort() === "members") list.sort((a,b) => (b.memberCount ?? 0) - (a.memberCount ?? 0));
    if (sort() === "name") list.sort((a,b) => a.name.localeCompare(b.name));
    return list;
  });
  let revision = 0;
  function search(text = query()) {
    setQuery(text);
    return bots() ? fetchBots() : fetchServers();
  }
  const hasMore = () =>
    typeof total() === "number" && results().length < (total() as number);

  const botsHasMore = () =>
    typeof total() === "number" && botResults().length < (total() as number);

  // Redirect /discover -> /discover/servers to match existing layout defaults
  createEffect(() => {
    if (location.pathname === "/discover") {
      navigate("/discover/servers", { replace: true });
    }
  });

  async function fetchBots(nextPage = 1, append = false) {
    const request = ++revision;
    if (!append) setSubmitted(query().trim());
    setLoading(true);
    setError(undefined);

    try {
      const data = (await directory().get("/discover/bots", {
        query: submitted() || undefined,
        page: nextPage,
        limit,
      })) as {
        bots: DiscoverBot[];
        page?: number;
        limit?: number;
        total?: number;
      };

      if (request !== revision) return;
      const bots = Array.isArray(data?.bots) ? data.bots : [];
      setBotResults((prev) => (append ? [...prev, ...bots] : bots));
      setPage(typeof data?.page === "number" ? data.page : nextPage);
      setTotal(typeof data?.total === "number" ? data.total : undefined);
    } catch (e) {
      if (request !== revision) return;
      setError(String(e));
      setBotResults([]);
      setTotal(undefined);
    } finally {
      if (request === revision) setLoading(false);
    }
  }

  async function fetchServers(nextPage = 1, append = false) {
    const request = ++revision;
    if (!append) setSubmitted(query().trim());
    setLoading(true);
    setError(undefined);

    try {
      const data = (await directory().get("/discover/servers", {
        query: submitted() || undefined,
        page: nextPage,
        limit,
      })) as {
        servers: DiscoverServer[];
        page?: number;
        limit?: number;
        total?: number;
      };

      if (request !== revision) return;
      const servers = Array.isArray(data?.servers) ? data.servers : [];
      setResults((prev) => (append ? [...prev, ...servers] : servers));
      setPage(typeof data?.page === "number" ? data.page : nextPage);
      setTotal(typeof data?.total === "number" ? data.total : undefined);
    } catch (e) {
      if (request !== revision) return;
      setError(String(e));
      setResults([]);
      setTotal(undefined);
    } finally {
      if (request === revision) setLoading(false);
    }
  }

  createEffect(() => {
    const path = location.pathname;
    if (path === "/discover/servers" || path === "/discover/bots")
      untrack(() => search(""));
  });

  function mediaUrl(kind: "icons" | "banners" | "avatars", id?: string) {
    if (!id) return undefined;
    return `${CONFIGURATION.DEFAULT_MEDIA_URL}/${kind}/${id}`;
  }

  async function joinByInvite(inviteCode: string) {
    const invite = await client()
      .api.get(`/invites/${inviteCode as ""}`)
      .then((data) => PublicChannelInvite.from(client(), data));

    openModal({
      type: "invite",
      invite,
    });
  }

  return (
    <Base>
      <Header placement="primary">
        <HeaderIcon>
          <MdExplore {...iconSize(22)} />
        </HeaderIcon>
        <Trans>Discover</Trans>
      </Header>

      <div
        use:scrollable={{
          class: content(),
        }}
      >
        <Column gap="lg" class={css({ width: "min(1100px, 100%)" })}>
          <section class="directory">
            <h1><Show when={bots()} fallback={<Trans>Find your community</Trans>}><Trans>Find bots</Trans></Show></h1>
            <form onSubmit={e => {e.preventDefault(); void search();}}>
              <input type="search" value={query()} aria-label={t`Search`}
                placeholder={bots() ? t`Search bots` : t`Search servers`}
                onInput={e => setQuery(e.currentTarget.value)} />
              <button type="submit"><Trans>Search</Trans></button>
            </form>
          </section>
          <div class="directory-tabs">
            <button aria-pressed={!bots()} onClick={() => navigate("/discover/servers")}><Trans>Servers</Trans></button>
            <button aria-pressed={bots()} onClick={() => navigate("/discover/bots")}><Trans>Bots</Trans></button>
            <Show when={!bots()}>
              <select aria-label={t`Sort loaded servers`} value={sort()} onChange={e => setSort(e.currentTarget.value)}>
                <option value="recommended"><Trans>Recommended</Trans></option>
                <option value="members"><Trans>Most members</Trans></option>
                <option value="name">A–Z</option>
              </select>
            </Show>
          </div>
          <Show when={submitted()}>
            <button class="directory-reset" onClick={() => search("")}>{submitted()} ×</button>
          </Show>
          <Show when={error()}>
            <Text class="label" size="small">
              {error()}
            </Text>
          </Show>

          <Show when={loading()}>
            <Text class="label" size="small">
              <Trans>Loading…</Trans>
            </Text>
          </Show>

          <Switch>
            <Match when={location.pathname === "/discover/bots"}>
              <CardsGrid>
                <For each={botResults()}>
                  {(bot) => (
                    <Card>
                      <CardBody>
                        <CardHeader>
                          <CardIconWrap>
                            <Show when={bot.avatar} fallback={<CardIconFallback />}>
                              <CardIcon
                                alt=""
                                src={mediaUrl("avatars", bot.avatar)}
                                loading="lazy"
                              />
                            </Show>
                          </CardIconWrap>

                          <Column gap="none" class={css({ minWidth: 0 })}>
                            <Text class="title" size="medium">
                              {bot.username}
                            </Text>
                          </Column>
                        </CardHeader>

                        <Show when={bot.description}>
                          <p class="directory-description">{bot.description}</p>
                        </Show>

                        <CardActions>
                          <Button
                            variant="tonal"
                            onPress={() => navigate(`/bot/${bot.id}`)}
                          >
                            <Trans>View</Trans>
                          </Button>
                        </CardActions>
                      </CardBody>
                    </Card>
                  )}
                </For>
              </CardsGrid>
            </Match>
            <Match when={location.pathname === "/discover/servers"}>
              <CardsGrid>
                <For each={sorted()}>
                  {(server) => (
                    <Card>
                      <CardBanner
                        style={{
                          "background-image": server.banner
                            ? `url(${mediaUrl("banners", server.banner)})`
                            : undefined,
                        }}
                      />

                      <CardBody>
                        <CardHeader>
                          <ServerBadge flags={server.flags} />
                          <CardIconWrap>
                            <Show
                              when={server.icon}
                              fallback={<CardIconFallback />}
                            >
                              <CardIcon
                                alt=""
                                src={mediaUrl("icons", server.icon)}
                                loading="lazy"
                              />
                            </Show>
                          </CardIconWrap>

                          <Column gap="none" class={css({ minWidth: 0 })}>
                            <Text class="title" size="medium">
                              {server.name}
                            </Text>
                            <Show when={typeof server.memberCount === "number"}>
                              <Text class="label" size="small">
                                <Trans>Members:</Trans> {server.memberCount}
                              </Text>
                            </Show>
                          </Column>
                        </CardHeader>

                        <Show when={server.description}>
                          <p class="directory-description">{server.description}</p>
                        </Show>

                        <CardActions>
                          <Button
                            variant="tonal"
                            isDisabled={!server.inviteCode}
                            onPress={() =>
                              server.inviteCode
                                ? joinByInvite(server.inviteCode).catch(showError)
                                : undefined
                            }
                          >
                            <Trans>Join</Trans>
                          </Button>
                        </CardActions>
                      </CardBody>
                    </Card>
                  )}
                </For>
              </CardsGrid>
            </Match>
          </Switch>

          <Show
            when={
              !loading() &&
              (location.pathname === "/discover/bots"
                ? botResults().length === 0
                : results().length === 0)
            }
          >
            <Text class="label" size="small">
              <Switch>
                <Match when={location.pathname === "/discover/bots"}>
                  <Trans>No bots found.</Trans>
                </Match>
                <Match when={location.pathname !== "/discover/bots"}>
                  <Trans>No servers found.</Trans>
                </Match>
              </Switch>
            </Text>
          </Show>

          <Show
            when={
              !loading() &&
              (location.pathname === "/discover/bots" ? botsHasMore() : hasMore())
            }
          >
            <Row class={css({ justifyContent: "center" })}>
              <Button
                variant="tonal"
                onPress={() =>
                  location.pathname === "/discover/bots"
                    ? fetchBots(page() + 1, true)
                    : fetchServers(page() + 1, true)
                }
              >
                <Trans>Load more</Trans>
              </Button>
            </Row>
          </Show>
        </Column>
      </div>
    </Base>
  );
}

type DiscoverServer = {
  name: string;
  description?: string;
  memberCount?: number;
  icon?: string;
  banner?: string;
  flags?: number;
  inviteCode?: string;
};

type DiscoverBot = {
  id: string;
  username: string;
  description?: string;
  avatar?: string;
  flags?: number;
  public?: boolean;
};

const Base = styled("div", {
  base: {
    width: "100%",
    display: "flex",
    flexDirection: "column",
    color: "var(--md-sys-color-on-surface)",
  },
});

const content = () =>
  css({
    ...main.raw(),
    padding: "20px clamp(12px, 3vw, 36px) 48px",
    gap: "24px",
    alignItems: "center",
    justifyContent: "flex-start",
  });

const HeaderIcon = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    gap: "12px",
    alignItems: "center",
  },
});

const CardsGrid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 290px), 1fr))",
    gap: "16px",
    width: "100%",
  },
});

const Card = styled("div", {
  base: {
    overflow: "hidden",
    display: "flex", flexDirection: "column", minWidth: 0,
    borderRadius: "18px",
    transition: "border-color .16s, transform .16s",
    _hover: { borderColor: "var(--md-sys-color-primary)", transform: "translateY(-2px)" },
    background: "var(--md-sys-color-surface-variant)",
    color: "var(--md-sys-color-on-surface)",
    border: "1px solid var(--md-sys-color-outline-variant)",
  },
});

const CardBanner = styled("div", {
  base: {
    height: "138px",
    backgroundImage: "linear-gradient(125deg,#302952,#785aff)",
    width: "100%",
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundColor: "var(--md-sys-color-surface)",
  },
});

const CardBody = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    padding: "18px", flex: 1,
  },
});

const CardHeader = styled("div", {
  base: {
    display: "flex",
    gap: "12px",
    alignItems: "center",
    minWidth: 0,
  },
});

const CardActions = styled("div", {
  base: {
    display: "flex",
    marginTop: "auto", justifyContent: "flex-end",
  },
});

const CardIconWrap = styled("div", {
  base: {
    width: "44px",
    height: "44px",
    borderRadius: "999px",
    overflow: "hidden",
    flex: "0 0 auto",
    background: "var(--md-sys-color-surface)",
    display: "grid",
    placeItems: "center",
    border: "1px solid var(--md-sys-color-outline-variant)",
  },
});

const CardIcon = styled("img", {
  base: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
});

const CardIconFallback = styled("div", {
  base: {
    width: "100%",
    height: "100%",
    background: "var(--md-sys-color-surface-variant)",
  },
});

function ServerBadge(props: { flags?: number }) {
  const { t } = useLingui();
  const tooltip = () =>
    props.flags === 1
      ? t`Official Server`
      : props.flags
        ? t`Verified`
        : undefined;

  return (
    <Show when={props.flags}>
      <span title={tooltip()} class={badgeWrap()}>
        {props.flags === 1 ? (
          <BiSolidCheckCircle size={12} />
        ) : (
          <BiRegularCheckCircle size={12} />
        )}
      </span>
    </Show>
  );
}

const badgeWrap = () =>
  css({
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    color: "var(--md-sys-color-primary)",
    flex: "0 0 auto",
  });
