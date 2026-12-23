/** Longest side a picture keeps; bigger ones are scaled down */
const MAX_SIDE = 2560;
const QUALITY = 0.84;

/** Moving pictures would lose their frames on a canvas */
async function isAnimated(file: File) {
  if (file.type === "image/gif") return true;
  if (file.type !== "image/png" && file.type !== "image/webp") return false;
  const head = new TextDecoder("latin1").decode(
    await file.slice(0, 4096).arrayBuffer(),
  );
  return head.includes(file.type === "image/png" ? "acTL" : "ANIM");
}

/**
 * Turn a picture into a smaller WebP before it is uploaded. The original comes
 * back untouched when it moves, can't be read, or would not get any smaller.
 */
export async function compressImage(file: File): Promise<File> {
  if (
    !/^image\/(jpeg|png|webp|bmp|avif)$/.test(file.type) ||
    (await isAnimated(file))
  )
    return file;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/webp", QUALITY),
    );
    // browsers that can't write WebP hand back a PNG
    if (blob?.type !== "image/webp" || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".webp", {
      type: "image/webp",
    });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}
