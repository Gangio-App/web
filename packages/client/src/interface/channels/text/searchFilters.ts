import type { API } from "stoat.js";

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * Smallest message id (ULID) for a moment in time, used as a before/after bound
 */
export function ulidAt(ms: number) {
  let time = "";
  let value = Math.max(0, Math.floor(ms));
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[value % 32] + time;
    value = Math.floor(value / 32);
  }
  return time + "0000000000000000";
}

/** "2026-12-14" or "today" / "yesterday" as the start of that day, local time */
function day(input: string): number | undefined {
  const now = new Date();
  if (input === "today")
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (input === "yesterday")
    return new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - 1,
    ).getTime();
  const match = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return undefined;
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
  return Number.isNaN(date.getTime()) ? undefined : date.getTime();
}

function nextDay(at: number) {
  const d = new Date(at);
  return d.setDate(d.getDate() + 1);
}

export type SearchQuery = Omit<API.DataMessageSearch, "include_users"> & {
  scope?: "current" | "server" | "servers" | "dms" | "open" | "mixed" | "all" | "notes";
  exclude?: string[];
  hostname?: string;
  kind?: "poll" | "forward" | "sticker";
  mentions?: string;
  filename?: string;
  in?: string;
  from?: string;

  has?: "image" | "video" | "file" | "sound" | "link" | "embed";
};

const HAS = ["image", "video", "file", "sound", "link", "embed"] as const;

/**
 * Turn the search box text into a search request.
 * Supports pinned:true, before:<date> and after:<date> next to plain words.
 */
export function parseSearch(text: string): SearchQuery {
  const query: SearchQuery = {};
  const words: string[] = [];

  for (const part of text.trim().split(/\s+/)) {
    const [key, ...rest] = part.split(":");
    const value = rest.join(":").toLowerCase();
    if (!rest.length || !value) {
      words.push(part);
      continue;
    }

    switch (key.toLowerCase()) {
      case "scope":
        if (["current","server","servers","dms","open","mixed","all","notes"].includes(value))
          query.scope = value as SearchQuery["scope"];
        else words.push(part);
        break;
      case "exclude":
        (query.exclude ??= []).push(value);
        break;
      case "hostname":
        query.hostname = value.replace(/^www\./, "");
        break;
      case "range": {
        const [start,end] = value.split("..").map(day);
        if (start == null || end == null || end < start) words.push(part);
        else { query.after = ulidAt(start - 1); query.before = ulidAt(nextDay(end)); }
        break;
      }
      case "mentions":
        query.mentions = value.replace(/^@/, "");
        break;
      case "in":
        query.in = value.replace(/^#/, "");
        break;
      case "filename":
        query.filename = value;
        break;
      case "from":
        query.from = value.replace(/^@/, "");
        break;
      case "has":
        if (value === "poll" || value === "forward" || value === "sticker") query.kind = value;
        else if ((HAS as readonly string[]).includes(value))
          query.has = value as SearchQuery["has"];
        else words.push(part);
        break;
      case "sort":
        if (value === "relevance") query.sort = "Relevance";
        else if (value === "oldest") query.sort = "Oldest";
        else if (value === "latest" || value === "newest")
          query.sort = "Latest";
        else words.push(part);
        break;
      case "pinned":
        query.pinned = value !== "false" && value !== "no";
        break;
      case "before": {
        const at = day(value);
        if (at === undefined) words.push(part);
        else query.before = ulidAt(at);
        break;
      }
      case "after": {
        const at = day(value);
        // after a day means from the end of that day
        if (at === undefined) words.push(part);
        else query.after = ulidAt(nextDay(at));
        break;
      }
      case "on":
      case "during": {
        const at = day(value);
        if (at === undefined) words.push(part);
        else {
          query.after = ulidAt(at - 1);
          query.before = ulidAt(nextDay(at));
        }
        break;
      }
      default:
        words.push(part);
    }
  }

  if (words.length) query.query = words.join(" ");
  return query;
}
