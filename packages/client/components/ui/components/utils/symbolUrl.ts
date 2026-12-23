import sprite from "../../../../symbols.generated.svg?url";
import names from "../../../../symbols.generated.json";
import solidSprite from "../../../../symbols.solid.svg?url";
import solidNames from "../../../../symbols.solid.json";

const available = new Set(names);
const solid = new Map(Object.entries(solidNames));
const aliases = new Map([
  ["expand_more", "keyboard_arrow_down"],
  ["expand_less", "keyboard_arrow_up"],
  ["phonelink_lock", "mobile_lock_portrait"],
  ["emoji_events", "trophy"],
  ["headset", "headphones"],
  ["at", "alternate_email"],
]);
/** These show on and off by being filled or hollow, so off keeps the outline */
const toggles = new Set(["bookmark", "favorite", "star"]);

/**
 * Where to find an icon by its Material name. Most of them are drawn by our
 * chunky filled set; anything it lacks stays Material.
 */
export function symbolUrl(name: string, filled = false) {
  const shape = filled || !toggles.has(name) ? solid.get(name) : undefined;
  if (shape) return solidSprite + "#" + shape;
  const id = aliases.get(name) ?? name;
  return available.has(id) ? sprite + "#" + id + (filled ? "-fill" : "") : undefined;
}
