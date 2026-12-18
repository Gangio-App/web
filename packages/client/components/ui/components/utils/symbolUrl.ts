import sprite from "../../../../symbols.generated.svg?url";
import names from "../../../../symbols.generated.json";

const available = new Set(names);
const aliases = new Map([
  ["expand_more", "keyboard_arrow_down"],
  ["expand_less", "keyboard_arrow_up"],
  ["auto_awesome", "auto_awesome_mosaic"],
  ["phonelink_lock", "mobile_lock_portrait"],
  ["emoji_events", "trophy"],
  ["headset", "headphones"],
  ["at", "alternate_email"],
]);

export function symbolUrl(name: string, filled = false) {
  const id = aliases.get(name) ?? name;
  return available.has(id) ? sprite + "#" + id + (filled ? "-fill" : "") : undefined;
}
