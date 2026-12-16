import { Handler } from "mdast-util-to-hast";
import { Plugin } from "unified";
import { visit } from "unist-util-visit";

import { Row } from "@revolt/ui";

import emojiMapping from "../../ui/emojiMapping.json";
import { UnicodeEmoji } from "../emoji";
import {
  RE_UNICODE_EMOJI,
  UNICODE_EMOJI_MAX_PACK,
  UNICODE_EMOJI_MIN_PACK,
  UNICODE_EMOJI_PUA_PACK,
  UnicodeEmojiPacks,
} from "../emoji/UnicodeEmoji";

const stripVariation = (str: string) => str.replace(/\uFE0F/g, "");

let shortcodes: Map<string, string> | undefined;
/** The :shortcode: that types an emoji, if it has one */
function shortcodeOf(emoji: string) {
  if (!shortcodes) {
    shortcodes = new Map();
    for (const [name, value] of Object.entries(emojiMapping as Record<string, string>)) {
      const key = stripVariation(value);
      // the first name wins: it's the one the picker shows
      if (!shortcodes.has(key)) shortcodes.set(key, name);
    }
  }
  return shortcodes.get(stripVariation(emoji));
}

/**
 * Render Unicode emoji, with its :shortcode: on hover so people learn how to send it
 */
export function RenderUnicodeEmoji(props: {
  str: string;
  pack: UnicodeEmojiPacks;
}) {
  const code = shortcodeOf(props.str);
  return code ? (
    <span
      style={{ display: "inline-block" }}
      use:floating={{
        tooltip: {
          placement: "top",
          content: () => (
            <Row align gap="lg">
              <span style={{ "--emoji-size": "3em" }}>
                <UnicodeEmoji emoji={props.str} pack={props.pack} />
              </span>
              <span>{`:${code}:`}</span>
            </Row>
          ),
          aria: `:${code}:`,
        },
      }}
    >
      <UnicodeEmoji emoji={props.str} pack={props.pack} />
    </span>
  ) : (
    <UnicodeEmoji emoji={props.str} pack={props.pack} />
  );
}

export function parseUnicodeEmoji(str: string): {
  str: string;
  pack?: UnicodeEmojiPacks;
} {
  const selectorChar = str[0];
  const selector = selectorChar.codePointAt(0);
  if (
    selector &&
    selector >= UNICODE_EMOJI_MIN_PACK &&
    selector <= UNICODE_EMOJI_MAX_PACK
  ) {
    return {
      str: str.substring(1),
      pack: UNICODE_EMOJI_PUA_PACK[selectorChar],
    };
  } else {
    return {
      str,
    };
  }
}

export const remarkUnicodeEmoji: Plugin = () => (tree) => {
  visit(
    tree,
    "text",
    (
      node: { type: "text"; value: string },
      idx,
      parent: { children: unknown[] },
    ) => {
      const elements = node.value.split(RE_UNICODE_EMOJI);
      if (elements.length === 1) return; // no matches

      // Generate initial node
      const newNodes: (
        | { type: "text"; value: string }
        | {
            type: "unicodeEmoji";
            str: string;
            pack?: UnicodeEmojiPacks;
          }
      )[] = [
        {
          type: "text",
          value: elements.shift()!,
        },
      ];

      // Process all timestamps
      for (let i = 0; i < elements.length / 2; i++) {
        newNodes.push({
          type: "unicodeEmoji",
          ...parseUnicodeEmoji(elements[i * 2]),
        });

        newNodes.push({
          type: "text",
          value: elements[i * 2 + 1],
        });
      }

      parent.children.splice(idx, 1, ...newNodes);
      return idx + newNodes.length;
    },
  );
};

export const unicodeEmojiHandler: Handler = (h, node) => {
  return {
    type: "element" as const,
    tagName: "unicodeEmoji",
    children: [],
    properties: {
      str: node.str,
      pack: node.pack,
    },
  };
};
