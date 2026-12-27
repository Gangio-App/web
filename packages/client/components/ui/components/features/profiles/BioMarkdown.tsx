import { createEffect, createMemo, createSignal, onCleanup, Show } from "solid-js";
import { useLingui } from "@lingui-solid/solid/macro";
import type { User } from "stoat.js";
import { styled } from "styled-system/jsx";
import { Markdown } from "@revolt/markdown";
import { liveFetch, privateProfileFor } from "@revolt/common/lib/gangio";
import { streamSeconds } from "@revolt/common/lib/streamTime";
import { streamDuration } from "@revolt/common/lib/StreamBadge";

// Only profile bios opt into these codes. Leave literal examples and code fences alone.
const tokens = /(`+|~{3,})[\s\S]*?\1|\\<|<(joined|spotify|streamtime|tz:[A-Za-z0-9_+./-]{1,64}|birthday:\d\d-\d\d|github:[A-Za-z0-9-]{1,39})>/g;

export function formatBio(content: string, locale: string, now: Date, created: Date,
  stream: () => string, spotify: string) {
  const clocks = new Map<string,string>();
  return content.replace(tokens, (raw, _literal, code?: string) => {
    if (!code) return raw;
    if (code === "joined") return created.toLocaleDateString(locale, {dateStyle:"long"});
    if (code === "streamtime") return "📺 " + stream();
    if (code === "spotify") {
      // Track metadata is text, never user-authored Markdown.
      return "Spotify · " + (spotify || "—").replace(/[\r\n]/g," ").replace(/[!-/:-@[-`{-~]/g,"\\$&");
    }
    const [kind, value] = code.split(":");
    if (kind === "github") {
      if (/^-|-$|--/.test(value)) return raw;
      return "[GitHub · " + value + "](https://github.com/" + value + ")";
    }
    if (kind === "birthday") {
      const [m,d] = value.split("-").map(Number);
      const birthday = new Date(Date.UTC(2000,m-1,d));
      if (birthday.getUTCMonth() !== m-1 || birthday.getUTCDate() !== d) return raw;
      return "🎂 " + birthday.toLocaleDateString(locale,{month:"long",day:"numeric",timeZone:"UTC"});
    }
    if (!clocks.has(value)) {
      if (clocks.size >= 8) return raw;
      try {
        clocks.set(value, new Intl.DateTimeFormat(locale, {
          timeZone:value,hour:"2-digit",minute:"2-digit",timeZoneName:"shortOffset",
        }).format(now));
      } catch { clocks.set(value,raw); }
    }
    return clocks.get(value)!;
  });
}

export function BioMarkdown(props: {user: User; content: string}) {
  const { i18n } = useLingui();
  const text = () => privateProfileFor(props.user) ? "" : props.content;
  const [now,setNow] = createSignal(new Date());
  const [track,setTrack] = createSignal("");
  const clock = createMemo(() => text().includes("<tz:") || text().includes("<streamtime>"));
  createEffect(() => {
    if (!clock()) return;
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      setNow(new Date());
      timer=setTimeout(tick,60000-Date.now()%60000);
    }
    tick();
    onCleanup(()=>clearTimeout(timer));
  });
  const listener = createMemo(() => text().includes("<spotify>") ? props.user.id : undefined);
  createEffect(() => {
    const id=listener();
    setTrack("");
    if (!id) return;
    let disposed=false;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh(){
      let label="";
      try {
        const response=await liveFetch("/api/spotify/nowplaying/"+id);
        if(response.ok){
          const data=await response.json();
          if(data.isPlaying && data.title) label=[data.title,data.artist].filter(Boolean).join(" — ").slice(0,200);
        }
      } catch { /* No public activity. */ }
      if(!disposed){
        setTrack(label);
        timer=setTimeout(refresh,30000);
      }
    }
    void refresh();
    onCleanup(()=>{disposed=true;clearTimeout(timer);});
  });
  const content=createMemo(()=>{
    const locale=i18n().locale || "en";
    return formatBio(text(),locale,now(),props.user.createdAt,()=>{
      const seconds=streamSeconds(props.user.id);
      return seconds ? streamDuration(seconds,locale) : "—";
    },track());
  });
  return <Show when={text()}>
    <BioBox>
      <Markdown content={content()} disallowBigEmoji compact />
    </BioBox>
  </Show>;
}

const BioBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    overflowWrap: "anywhere",
    "& > *": { margin: 0 },
    "& p": { margin: 0 },
    "& :is(ul,ol)": { margin: 0, paddingInlineStart: "20px" },
    "& li + li": { marginTop: "2px" },
    "& blockquote": { margin: 0 },
    "& :is(h1,h2,h3,h4,h5,h6)": { margin: 0, lineHeight: 1.3 },
  },
});
