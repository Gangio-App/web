// Only transform bare local Autumn previews. Never rewrite originals, signed URLs,
// third-party media or existing query strings.
export function previewAt(src: string | undefined, width: number) {
  if (!src || !width || width > 960) return src;
  if (!src.startsWith("/autumn/") && !src.startsWith(location.origin + "/autumn/")) return src;
  if (!/\/autumn\/(avatars|icons|banners|attachments)\/[a-zA-Z0-9_-]{20,128}$/.test(src)) return src;
  const size = [64, 128, 256, 512, 960].find(size => size >= width);
  return size ? src + "?width=" + size : src;
}
