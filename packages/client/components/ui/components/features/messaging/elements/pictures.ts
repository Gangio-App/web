import type { File, ImageEmbed, MessageEmbed, VideoEmbed, WebsiteEmbed } from "stoat.js";

/** One thing the picture viewer can show */
export type Picture = { file?: File; embed?: ImageEmbed; gif?: VideoEmbed };

/** Every picture in a message, in the order it is drawn: uploads first, then links */
export function picturesOf(files?: File[] | null, embeds?: MessageEmbed[] | null): Picture[] {
  const list: Picture[] = [];
  for (const file of files ?? []) if (file.metadata?.type === "Image") list.push({ file });
  for (const e of embeds ?? []) {
    if (e.type === "Image") list.push({ embed: e as ImageEmbed });
    else if (e.type === "Website") {
      const site = e as WebsiteEmbed;
      if (site.specialContent?.type !== "GIF" && !site.originalUrl?.startsWith("https://tenor.com")) continue;
      if (site.image) list.push({ embed: site.image });
      else if (site.video) list.push({ gif: site.video });
    }
  }
  return list;
}

export const samePicture = (a: Picture, b: Picture) =>
  a.file || b.file ? a.file?.id === b.file?.id : (a.embed ?? a.gif)?.url === (b.embed ?? b.gif)?.url;
