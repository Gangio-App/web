export const railIcons = [
  "folder",
  "favorite",
  "star",
  "sports_esports",
  "music_note",
  "work",
  "school",
  "bookmark",
  "groups",
  "code",
  "public",
  "chat",
];
export type RailFolder = {
  id: string;
  ids: string[];
  name: string;
  color: string;
  icon: string;
  showIcon: boolean;
};
export function makeFolder(ids: string[], name = ""): RailFolder {
  return {
    id: "folder-" + crypto.randomUUID(),
    ids,
    name,
    color: "#8264fa",
    icon: "folder",
    showIcon: false,
  };
}
export function normalizeFolders(input: unknown): RailFolder[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const result: RailFolder[] = [];
  for (const f of input) {
    if (
      !f ||
      typeof f.id !== "string" ||
      !/^folder-[a-f0-9-]{36}$/.test(f.id) ||
      seen.has(f.id) ||
      !Array.isArray(f.ids)
    )
      continue;
    const ids: string[] = [];
    for (const id of f.ids) {
      if (
        typeof id === "string" &&
        /^[A-Z0-9]{26}$/.test(id) &&
        !seen.has(id)
      ) {
        seen.add(id);
        ids.push(id);
      }
    }
    if (!ids.length) continue;
    seen.add(f.id);
    result.push({
      id: f.id,
      ids,
      name: typeof f.name === "string" ? f.name.slice(0, 64) : "",
      showIcon: f.showIcon === true,
      color:
        typeof f.color === "string" && /^#[0-9a-f]{6}$/i.test(f.color)
          ? f.color
          : "#8264fa",
      icon: railIcons.includes(f.icon) ? f.icon : "folder",
    });
  }
  return result;
}
export type DropZone = "before" | "inside" | "after";
export function moveRail(
  order: string[],
  folders: RailFolder[],
  source: string,
  target: string,
  zone: DropZone,
) {
  const original = { order, folders };
  const group = folders.find((f) => f.id === source);
  const moving = group
    ? order.filter((id) => group.ids.includes(id))
    : [source];
  const dest = folders.find((f) => f.id === target || f.ids.includes(target));
  if (
    !moving.length ||
    moving.some((id) => !order.includes(id)) ||
    source === target ||
    moving.includes(target) ||
    (!order.includes(target) && !dest) ||
    (group && dest === group)
  )
    return original;
  if (group && zone === "inside") return original;
  let next = folders.map((f) => ({
    ...f,
    ids: f.ids.filter((id) => !moving.includes(id)),
  }));
  const into = next.find((f) => f.id === dest?.id);
  const list = order.filter((id) => !moving.includes(id));
  const inside = zone === "inside";
  const boundary = !!group || target === dest?.id;
  const last = zone === "after" || inside;
  const block =
    boundary && into ? list.filter((id) => into.ids.includes(id)) : [target];
  if (!block.length) return original;
  const index = list.indexOf(last ? block[block.length - 1] : block[0]);
  if (index < 0) return original;
  list.splice(index + Number(last), 0, ...moving);
  if (group) next = next.map((f) => (f.id === source ? group : f));
  else if (into && (!boundary || inside)) into.ids.push(source);
  else if (inside) next.push(makeFolder([target, source]));
  return {
    order: list,
    folders: next
      .filter((f) => f.ids.length)
      .map((f) => ({ ...f, ids: list.filter((id) => f.ids.includes(id)) })),
  };
}
