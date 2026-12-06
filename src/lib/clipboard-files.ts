/**
 * Files from the clipboard, for the example uploaders in requests and
 * templates: what a paste carries (screenshots, "Copy image", files copied
 * in Explorer or Finder), or the clipboard read on a button press.
 */

/** The files in a paste, in the order they were copied */
export function pastedFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files ?? []);
  if (files.length) return files;
  return Array.from(data.items ?? [])
    .filter((i) => i.kind === "file")
    .map((i) => i.getAsFile())
    .filter((f): f is File => !!f);
}

const NOT_TEXT_INPUTS = new Set(["button", "checkbox", "radio", "file", "range", "color", "submit", "reset", "image"]);

/** A box you type in: a paste with words in it belongs there, not to the examples */
export function isTextTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && !NOT_TEXT_INPUTS.has(el.type);
}

/** Whether a paste has words in it (copying from Word or a web page also carries a picture of the text) */
export function pasteHasText(data: DataTransfer | null): boolean {
  return !!data && data.getData("text/plain").trim() !== "";
}

/** A name the browser makes up for a pasted picture ("image.png"), not one somebody chose */
export function isMadeUpName(name: string): boolean {
  return /^(image|blob)(\.\w+)?$/i.test(name);
}

/**
 * The images on the clipboard, read when a button is pressed. Browsers ask
 * the first time (Chrome) or show their own Paste button (Safari).
 */
export async function readClipboardImages(): Promise<{ files: File[] } | { error: "unsupported" | "denied" }> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.read) return { error: "unsupported" };
  try {
    const items = await navigator.clipboard.read();
    const files: File[] = [];
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith("image/"));
      if (!type) continue;
      const blob = await item.getType(type);
      const ext = (type.split("/")[1] ?? "png").replace("jpeg", "jpg").replace(/\+.*$/, "");
      files.push(new File([blob], `image.${ext}`, { type }));
    }
    return { files };
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    // An empty clipboard is a DataError in some browsers: nothing to add
    if (name === "DataError") return { files: [] };
    return { error: name === "NotAllowedError" ? "denied" : "unsupported" };
  }
}

/**
 * An image over the size limit, made into a JPEG that fits (a full-screen
 * screenshot can be 8 MB as a PNG). Smaller images, GIFs (shrinking would
 * stop them moving) and anything the browser can't open pass through as
 * they are.
 */
export async function fitImage(file: File, maxBytes: number): Promise<File> {
  if (file.size <= maxBytes || file.type === "image/gif" || typeof createImageBitmap !== "function") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  try {
    let scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
    for (let i = 0; i < 5; i++) {
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      // JPEG has no see-through parts: those turn white, not black
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
      if (blob && blob.size <= maxBytes) {
        return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
      }
      scale *= 0.75;
    }
    return file;
  } finally {
    bitmap.close();
  }
}

/** "⌘V" on a Mac, iPhone or iPad, else "Ctrl+V" */
export function pasteShortcut(): string {
  if (typeof navigator === "undefined") return "Ctrl+V";
  return /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘V" : "Ctrl+V";
}
