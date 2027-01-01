import type { Attachment } from "stream-chat";

function pixels(value: string): number {
  return value.endsWith("px") ? Number.parseFloat(value) : 0;
}

/**
 * Asks for photos at the size they are shown, like the chat library does by default.
 * GIFs keep their original file, because a resized copy may stop moving.
 */
export function chatImageSize(attachment: Attachment, element: HTMLElement): { url: string } {
  const source = attachment.image_url || attachment.thumb_url || "";
  if (!URL.canParse(source)) return { url: source };
  const url = new URL(source);
  if (url.pathname.toLowerCase().endsWith(".gif")) return { url: source };

  const style = getComputedStyle(element);
  const maxHeight = pixels(style.maxHeight) || pixels(style.height);
  const maxWidth = pixels(style.maxWidth);
  if (!maxHeight || !maxWidth) return { url: source };
  const originalHeight = Number(url.searchParams.get("oh")) || 1;
  const originalWidth = Number(url.searchParams.get("ow")) || 1;
  // Twice the shown size, so photos stay sharp on phone screens.
  const height = 2 * Math.round(Math.max(maxHeight, (maxWidth / originalWidth) * originalHeight));
  const width = 2 * Math.round(Math.max(maxHeight, (maxWidth / originalHeight) * originalWidth));
  url.searchParams.set("h", String(height));
  url.searchParams.set("w", String(width));
  return { url: url.href };
}
