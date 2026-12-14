/**
 * Message tones: a small tag ("joke", "serious", …) so people read a message
 * the way it was meant. Stored as two invisible characters at the end of the
 * message, so no server change is needed and other clients just ignore it.
 */

export type ToneKey = "joke" | "serious" | "question" | "hype" | "venting" | "sarcasm";

export const TONES: { key: ToneKey; emoji: string; colour: string }[] = [
  { key: "joke", emoji: "😂", colour: "#fbbf24" },
  { key: "serious", emoji: "🧠", colour: "#94a3b8" },
  { key: "question", emoji: "❓", colour: "#60a5fa" },
  { key: "hype", emoji: "🔥", colour: "#f97316" },
  { key: "venting", emoji: "💭", colour: "#a78bfa" },
  { key: "sarcasm", emoji: "🙃", colour: "#f472b6" },
];

const MARK = "⁣";
const CODE: Record<ToneKey, string> = {
  joke: "​",
  serious: "‌",
  question: "‍",
  hype: "⁠",
  venting: "⁢",
  sarcasm: "⁤",
};
const BY_CODE = Object.fromEntries(Object.entries(CODE).map(([k, v]) => [v, k as ToneKey]));

/** Add a tone to message text */
export function withTone(content: string, tone?: ToneKey) {
  if (!tone || !content.trim()) return content;
  return content + MARK + CODE[tone];
}

/** The tone of a message, if it has one */
export function toneOf(content?: string | null) {
  if (!content || content.length < 2 || content[content.length - 2] !== MARK) return undefined;
  const key = BY_CODE[content[content.length - 1]];
  return key ? TONES.find((t) => t.key === key) : undefined;
}
