import { For, Show, createResource, createSignal } from "solid-js";
import { Trans, useLingui } from "@lingui-solid/solid/macro";
import { PublicBot } from "stoat.js";
import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { Markdown } from "@revolt/markdown";
import { Avatar } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { useBotScopes } from "@revolt/common/lib/botScopes";

// Curated commands are tied to the listed account, never the editable display name.
export const autoModId = "01M9B0ZD84G869SGTBTP198S9R";
export const cadenceId = "01MAT6HS6QX5S865RAENQ3K7TM";

export function BotLabel(props: { id: string }) {
  const { t } = useLingui();
  const verified = () => props.id === autoModId || props.id === cadenceId;
  const label = () => verified() ? t`Verified bot` : "BOT";
  return <span class="dc-tag" title={label()} aria-label={label()}>
    <Show when={verified()}><Symbol size={14}>verified</Symbol></Show>
    BOT
  </span>;
}

export function useBotDescription() {
  const { t } = useLingui();
  return (id: string, original?: string | null) => {
    if (id === autoModId) return t`Protect your server from spam and manage warnings, timeouts and bans with slash commands.`;
    if (id === cadenceId) return t`Play music in voice channels. Use !play to request a song and !help to see commands.`;
    return original;
  };
}

export function BotPage(props: { id: string }) {
  const describe = useBotDescription();
  const client = useClient();
  const navigate = useNavigate();
  const { openModal, showError } = useModals();
  const { t } = useLingui();
  const { BOT_DATA_ACCESS_SCOPES, findBotDataAccess, findBotPermission } = useBotScopes();
  const [copied, setCopied] = createSignal(false);
  const [result, {refetch}] = createResource(() => props.id, async id => {
    setCopied(false);
    if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(id)) return;
    const api = client().api;
    const directory = api as unknown as {get(path:string, params:{id:string}):Promise<{bots:{id:string;serverCount:number}[]}>};
    const listing = (await directory.get("/discover/bots",{id})).bots.find(b => b.id === id);
    if (!listing) return;
    const bot = new PublicBot(client(), await api.get(`/bots/${id as ""}/invite`));
    const data = bot.dataAccess.map(key => findBotDataAccess(key)).filter(s => !!s);
    return {bot, count:listing.serverCount, data:data.length ? data : BOT_DATA_ACCESS_SCOPES};
  });
  return <section class="bot-profile">
    <button class="bot-back" onClick={() => navigate("/discover/bots")}><Symbol size={20}>arrow_back</Symbol><Trans>Bots</Trans></button>
    <Show when={!result.loading} fallback={<p role="status"><Trans>Loading…</Trans></p>}>
      <Show when={!result.error && result()} keyed fallback={<div class="bot-panel"><Trans>This bot is unavailable.</Trans> <button class="bot-back" onClick={() => refetch()}><Trans>Retry</Trans></button></div>}>
        {({bot,count,data}) => <>
          <div class="bot-head">
            <Avatar size={84} src={bot.avatar?.originalUrl} fallback={bot.username}/>
            <div class="bot-id"><h1>{bot.username} <BotLabel id={bot.id} /></h1>
              <span class="bot-count"><Symbol size={18}>dns</Symbol>{count} <Trans>servers</Trans></span>
            </div>
            <div class="bot-actions">
              <button onClick={() => openModal({type:"add_bot", invite:bot})}><Symbol size={20}>add</Symbol><Trans>Add to server</Trans></button>
              <button onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.origin + "/discover/bots/" + bot.id);
                  setCopied(true);
                  setTimeout(() => setCopied(false),2000);
                } catch(error) { showError(error); }
              }}><Symbol size={18}>link</Symbol>{copied() ? <Trans>Copied</Trans> : <Trans>Copy link</Trans>}</button>
            </div>
          </div>
          <div class="bot-columns">
            <div>
              <section class="bot-panel"><h2><Symbol size={21}>smart_toy</Symbol><Trans>Overview</Trans></h2>
                <Show when={describe(bot.id, bot.description)} fallback={<Trans>No description provided.</Trans>}>{description => <Markdown content={description()} />}</Show>
              </section>
              <Show when={bot.id === autoModId}>
                <section class="bot-panel"><h2><Symbol size={21}>terminal</Symbol><Trans>Commands</Trans></h2>
                  <For each={[
                    ["/help",t`Show available commands`], ["/warn",t`Warn a member`],
                    ["/timeout",t`Time out a member`], ["/kick",t`Remove a member`],
                    ["/ban",t`Ban a member`], ["/unban",t`Remove a ban`]
                  ]}>{row => <div class="bot-command"><code>{row[0]}</code>{row[1]}</div>}</For>
                </section>
              </Show>
              <Show when={bot.id === cadenceId}>
                <section class="bot-panel"><h2><Symbol size={21}>terminal</Symbol><Trans>Commands</Trans></h2>
                  <For each={[
                    ["!setup",t`Set the bot up in chat`], ["!play",t`Play a song or link`],
                    ["!search",t`Search for songs`], ["!queue",t`Show the queue`],
                    ["!skip",t`Skip to the next song`], ["!filter",t`Change the sound filter`],
                    ["!lyrics",t`Show song lyrics`], ["!help",t`Show available commands`]
                  ]}>{row => <div class="bot-command"><code>{row[0]}</code>{row[1]}</div>}</For>
                </section>
              </Show>
              <section class="bot-panel"><h2><Symbol size={21}>shield</Symbol><Trans>Requested permissions</Trans></h2>
                <div class="bot-scopes">
                  <For each={bot.permissions} fallback={<Trans>No permissions requested.</Trans>}>{key => {
                    const scope = findBotPermission(key);
                    return <span title={scope ? scope.description : key}><Symbol size={16}>check</Symbol>{scope ? scope.title : key}</span>;
                  }}</For>
                </div>
              </section>
            </div>
            <section class="bot-panel"><h2><Symbol size={21}>visibility</Symbol><Trans>Data access</Trans></h2>
              <For each={data}>{scope => <div class="bot-access">
                <Symbol size={21}>{scope.icon}</Symbol><div><strong>{scope.title}</strong><p>{scope.description}</p></div>
              </div>}</For>
              <Show when={bot.privacyPolicyUrl && /^https?:\/\//i.test(bot.privacyPolicyUrl)} fallback={<small><Trans>Its developer has not shared a privacy policy.</Trans></small>}>
                <a href={bot.privacyPolicyUrl!} target="_blank" rel="noopener noreferrer"><Trans>Privacy Policy</Trans> ↗</a>
              </Show>
              <Show when={bot.termsOfServiceUrl && /^https?:\/\//i.test(bot.termsOfServiceUrl)}>
                <p><a href={bot.termsOfServiceUrl!} target="_blank" rel="noopener noreferrer"><Trans>Terms of Service</Trans> ↗</a></p>
              </Show>
            </section>
          </div>
        </>}
      </Show>
    </Show>
  </section>;
}
