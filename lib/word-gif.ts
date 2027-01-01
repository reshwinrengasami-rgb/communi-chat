import { encodeGif, toColourIndexes } from "@/lib/gif-encoder";

export const gifStyles = ["bounce", "grow", "wiggle", "slide", "typing", "colours"] as const;
export type GifStyle = (typeof gifStyles)[number];

/** Shown before anything is typed. */
export const readyWords = ["Hello", "Thank you", "Good morning", "Good night", "Yes", "No"];

const size = 200;
const frameCount = 14;
const textWidth = 165;
const textHeight = 130;
const backgrounds: Record<GifStyle, string> = {
  bounce: "#006699",
  grow: "#993366",
  wiggle: "#336633",
  slide: "#663399",
  typing: "#333333",
  colours: "#006699",
};
const changingBackgrounds = ["#006699", "#663399", "#993366", "#993300", "#336633", "#006666", "#333399"];

function wrap(context: CanvasRenderingContext2D, text: string): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines.at(-1);
    if (last !== undefined && context.measureText(`${last} ${word}`).width <= textWidth) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
}

/** Picks the largest letters that fit. */
function fit(context: CanvasRenderingContext2D, text: string) {
  for (let fontSize = 64; ; fontSize -= 2) {
    context.font = `800 ${fontSize}px system-ui, sans-serif`;
    const lines = wrap(context, text);
    const lineHeight = fontSize * 1.2;
    const fits = lines.length * lineHeight <= textHeight
      && lines.every((line) => context.measureText(line).width <= textWidth);
    if (fits || fontSize <= 6) return { lines, lineHeight };
  }
}

/** Makes a moving picture of exactly the given words, and nothing else. */
export function makeWordGif(text: string, style: GifStyle): Blob {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("This device cannot draw GIFs.");
  const { lines, lineHeight } = fit(context, text);
  const letterCount = lines.reduce((total, line) => total + Array.from(line).length, 0);
  context.textBaseline = "middle";

  const frames = Array.from({ length: frameCount }, (_, frame) => {
    const wave = Math.sin((frame / frameCount) * Math.PI * 2);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = style === "colours"
      ? changingBackgrounds[Math.floor(frame / 2) % changingBackgrounds.length]
      : backgrounds[style];
    context.fillRect(0, 0, size, size);
    context.translate(size / 2, size / 2);
    if (style === "bounce") context.translate(0, wave * 24);
    if (style === "grow") context.scale(0.85 + wave * 0.15, 0.85 + wave * 0.15);
    if (style === "wiggle") context.rotate(wave * 0.12);
    // Slides in from the left, then stays still so it can be read.
    if (style === "slide") context.translate(-size * Math.max(0, 1 - frame / 5) ** 2, 0);

    context.fillStyle = "#ffffff";
    let lettersLeft = style === "typing" ? Math.ceil(letterCount * Math.min(1, (frame + 1) / 9)) : letterCount;
    lines.forEach((line, index) => {
      const letters = Array.from(line);
      const shown = letters.slice(0, Math.max(0, lettersLeft)).join("");
      lettersLeft -= letters.length;
      context.fillText(
        shown,
        -context.measureText(line).width / 2,
        (index - (lines.length - 1) / 2) * lineHeight,
      );
    });
    return toColourIndexes(context.getImageData(0, 0, size, size).data);
  });
  return new Blob([encodeGif(frames, size, size, 100)], { type: "image/gif" });
}
