async function load(url: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status}`);
  return res.blob();
}

/** The clipboard only takes PNG, so anything else is drawn again; of an animated one that is the first frame */
async function asPng(url: string) {
  const blob = await load(url);
  if (blob.type === "image/png") return blob;
  const picture = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = picture.width;
  canvas.height = picture.height;
  canvas.getContext("2d")!.drawImage(picture, 0, 0);
  picture.close();
  return new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("no picture"))), "image/png"));
}

/** Put the picture itself on the clipboard. The browser wants to hear about it within the click, so it gets a promise */
export const copyPicture = (url: string) => navigator.clipboard.write([new ClipboardItem({ "image/png": asPng(url) })]);

/** Save a picture to the computer, or open it where the page isn't allowed to read it */
export async function savePicture(url: string, name: string) {
  try {
    const href = URL.createObjectURL(await load(url));
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 60_000);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
