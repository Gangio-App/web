/**
 * The channels read in the last few minutes, kept across a reload.
 *
 * The server saves what you read 6 to 10 seconds later. Reloading before that
 * used to bring everything back as new.
 */
const KEEP = 10 * 60 * 1000;
const MOST = 100;

type Entry = [messageId: string, at: number];

export function readMemory(user: () => string | undefined) {
  const key = () => `gangio:reads:${user()}`;

  function recall(): Record<string, Entry> {
    try {
      const all = JSON.parse(localStorage.getItem(key()) ?? "{}") as Record<string, Entry>;
      const now = Date.now();
      return Object.fromEntries(Object.entries(all).filter(([, [, at]]) => now - at < KEEP));
    } catch {
      return {};
    }
  }

  return {
    save(channel: string, message: string) {
      if (!user()) return;
      try {
        const { [channel]: _, ...rest } = recall();
        // newest last, so the oldest ones are dropped first
        const kept = [...Object.entries(rest), [channel, [message, Date.now()]] as const].slice(-MOST);
        localStorage.setItem(key(), JSON.stringify(Object.fromEntries(kept)));
      } catch {
        // storage is optional
      }
    },
    load(): Record<string, string> {
      if (!user()) return {};
      return Object.fromEntries(Object.entries(recall()).map(([id, [message]]) => [id, message]));
    },
  };
}
