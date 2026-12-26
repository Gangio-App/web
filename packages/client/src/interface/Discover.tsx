import { autoModId, BotPage } from "./BotPage";
import "./directory.css";
import { For, Match, Show, Switch, createEffect, createSignal, untrack, createMemo } from "solid-js";

import { PublicChannelInvite } from "stoat.js";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { CONFIGURATION } from "@revolt/common";
import { iconSize, Header, main } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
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
  const botId = () => location.pathname.match(/^\/discover\/bots\/([^/]+)\/?$/)?.[1];
  const bots = () => !!botId() || location.pathname === "/discover/bots";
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

  let previousTab = "";
  createEffect(() => {
    const path = location.pathname;
    if (botId() || previousTab === path) return;
    previousTab = path;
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

  const items = () => (bots() ? botResults().length : sorted().length);
  const initials = (name: string) => (name.trim()[0] ?? "?").toUpperCase();
  /** a steady tint per name, so servers without a banner still look different */
  const tint = (name: string) => {
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
    return `hsl(${230 + (h % 90)} 38% 26%)`;
  };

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
        <div class="dc">
          <Show when={!botId()} fallback={<BotPage id={botId()!} />}>
          <section class="dc-hero">
            <div class="dc-hero-text">
              <h1>
                <Show when={bots()} fallback={<Trans>Find your community</Trans>}>
                  <Trans>Find bots</Trans>
                </Show>
              </h1>
              <p>
                <Show
                  when={bots()}
                  fallback={<Trans>Public servers to hang out, play and build things together.</Trans>}
                >
                  <Trans>Public bots that add music, moderation, games and more to your server.</Trans>
                </Show>
              </p>
              <Show when={bots()}><div class="bot-actions"><button onClick={() => navigate("/settings/bots")}><Symbol size={19}>add</Symbol><Trans>Create bot</Trans></button><a href="/developers" target="_blank" rel="noopener"><Symbol size={19}>menu_book</Symbol><Trans>Developer documentation</Trans></a></div></Show>
              <form
                class="dc-search"
                onSubmit={(e) => {
                  e.preventDefault();
                  void search();
                }}
              >
                <Symbol size={22}>search</Symbol>
                <input
                  type="search"
                  value={query()}
                  aria-label={t`Search`}
                  placeholder={bots() ? t`Search bots` : t`Search servers`}
                  onInput={(e) => setQuery(e.currentTarget.value)}
                />
                <button type="submit">
                  <Trans>Search</Trans>
                </button>
              </form>
            </div>
          </section>

          <div class="dc-bar">
            <div class="dc-seg" role="tablist">
              <button role="tab" aria-selected={!bots()} onClick={() => navigate("/discover/servers")}>
                <Symbol size={18}>groups</Symbol>
                <Trans>Servers</Trans>
              </button>
              <button role="tab" aria-selected={bots()} onClick={() => navigate("/discover/bots")}>
                <Symbol size={18}>smart_toy</Symbol>
                <Trans>Bots</Trans>
              </button>
            </div>
            <div class="dc-meta">
              <Show when={submitted()}>
                <button class="dc-chip" onClick={() => search("")} aria-label={t`Clear search`}>
                  {submitted()}
                  <Symbol size={16}>close</Symbol>
                </button>
              </Show>
              <Show when={!loading() && typeof total() === "number"}>
                <span class="dc-count">
                  {total()} <Show when={bots()} fallback={<Trans>servers</Trans>}><Trans>bots</Trans></Show>
                </span>
              </Show>
              <Show when={!bots()}>
                <label class="dc-sort">
                  <Symbol size={18}>sort</Symbol>
                  <select aria-label={t`Sort loaded servers`} value={sort()} onChange={(e) => setSort(e.currentTarget.value)}>
                    <option value="recommended">{t`Recommended`}</option>
                    <option value="members">{t`Most members`}</option>
                    <option value="name">A–Z</option>
                  </select>
                </label>
              </Show>
            </div>
          </div>

          <Show when={error()}>
            <div class="dc-note" role="alert">
              <Symbol size={22}>error</Symbol>
              <span>
                <Trans>Couldn't load the directory.</Trans>
              </span>
              <button onClick={() => search(submitted())}>
                <Trans>Try again</Trans>
              </button>
            </div>
          </Show>

          <div class="dc-grid">
            <Show when={loading() && items() === 0}>
              <For each={[1, 2, 3, 4, 5, 6]}>{() => <div class="dc-card dc-skel" aria-hidden="true" />}</For>
            </Show>

            <Show when={bots()}>
              <For each={[true,false]}>{featured => {
                const group = createMemo(() => botResults().filter(bot => (bot.id === autoModId) === featured));
                return <Show when={group().length}>
                  <h2 class="bot-section">{featured ? <Trans>Featured bots</Trans> : <Trans>Community bots</Trans>}</h2>
                  <For each={group()}>
                {(bot) => (
                  <article class="dc-card bot-tile">
                    <div class="dc-banner dc-banner-bot"><Symbol size={64}>smart_toy</Symbol></div>
                    <div class="dc-body">
                      <div class="dc-icon">
                        <Show when={bot.avatar} fallback={<span>{initials(bot.username)}</span>}>
                          <img alt="" src={mediaUrl("avatars", bot.avatar)} loading="lazy" />
                        </Show>
                      </div>
                      <h2 class="dc-name">
                        <span>{bot.username}</span>
                        <span class="dc-tag">BOT</span>
                      </h2>
                      <Show when={bot.description}>
                        <p class="directory-description">{bot.description}</p>
                      </Show>
                      <Show when={bot.serverCount != null}><span class="bot-count"><Symbol size={17}>dns</Symbol>{bot.serverCount} <Trans>servers</Trans></span></Show>
                      <button class="dc-join" onClick={() => navigate(`/discover/bots/${bot.id}`)}>
                        <Trans>View bot</Trans>
                      </button>
                    </div>
                  </article>
                )}
                  </For>
                </Show>;
              }}</For>
            </Show>

            <Show when={!bots()}>
              <For each={sorted()}>
                {(server) => (
                  <article class="dc-card">
                    <div
                      class="dc-banner"
                      style={{
                        "background-color": tint(server.name),
                        "background-image": server.banner ? `url(${mediaUrl("banners", server.banner)})` : undefined,
                      }}
                    />
                    <div class="dc-body">
                      <div class="dc-icon">
                        <Show when={server.icon} fallback={<span>{initials(server.name)}</span>}>
                          <img alt="" src={mediaUrl("icons", server.icon)} loading="lazy" />
                        </Show>
                      </div>
                      <h2 class="dc-name">
                        <ServerBadge flags={server.flags} />
                        <span>{server.name}</span>
                      </h2>
                      <Show when={typeof server.memberCount === "number"}>
                        <div class="dc-members">
                          <Symbol size={16}>person</Symbol>
                          {server.memberCount?.toLocaleString()} <Trans>members</Trans>
                        </div>
                      </Show>
                      <Show when={server.description}>
                        <p class="directory-description">{server.description}</p>
                      </Show>
                      <button
                        class="dc-join"
                        disabled={!server.inviteCode}
                        onClick={() =>
                          server.inviteCode ? joinByInvite(server.inviteCode).catch(showError) : undefined
                        }
                      >
                        <Trans>Join</Trans>
                      </button>
                    </div>
                  </article>
                )}
              </For>
            </Show>
          </div>

          <Show when={!loading() && !error() && items() === 0}>
            <div class="dc-empty">
              <Symbol size={44}>travel_explore</Symbol>
              <b>
                <Show when={bots()} fallback={<Trans>No servers found.</Trans>}>
                  <Trans>No bots found.</Trans>
                </Show>
              </b>
              <span>
                <Trans>Try a different word, or clear the search.</Trans>
              </span>
            </div>
          </Show>

          <Show when={!loading() && (bots() ? botsHasMore() : hasMore())}>
            <div class="dc-more">
              <button onClick={() => (bots() ? fetchBots(page() + 1, true) : fetchServers(page() + 1, true))}>
                <Trans>Load more</Trans>
              </button>
            </div>
          </Show>
          </Show>
        </div>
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
  serverCount?: number;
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
    padding: "20px clamp(12px, 3vw, 36px) 56px",
    alignItems: "center",
    justifyContent: "flex-start",
  });

const HeaderIcon = styled("div", {
  base: {
    display: "grid",
    placeItems: "center",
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
