import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./gif-encoder.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { colourIndex, encodeGif, toColourIndexes } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

/** A separate, plain GIF reader, so the test does not trust the code it checks. */
function decodeFrames(gif) {
  const frames = [];
  let at = 13 + 768;
  while (gif[at] !== 0x3b) {
    if (gif[at] === 0x21) {
      at += 2;
      while (gif[at]) at += gif[at] + 1;
      at++;
      continue;
    }
    assert.equal(gif[at], 0x2c);
    at += 11;
    const data = [];
    while (gif[at]) {
      data.push(...gif.slice(at + 1, at + 1 + gif[at]));
      at += gif[at] + 1;
    }
    at++;
    const pixels = [];
    let position = 0, size = 9, table = [], previous = null;
    for (;;) {
      let code = 0;
      for (let bit = 0; bit < size; bit++, position++) code |= ((data[position >> 3] >> (position & 7)) & 1) << bit;
      if (code === 257) break;
      if (code === 256) {
        table = Array.from({ length: 258 }, (_, i) => [i]);
        size = 9;
        previous = null;
        continue;
      }
      const entry = table[code] ?? [...previous, previous[0]];
      pixels.push(...entry);
      if (previous && table.length < 4096) table.push([...previous, entry[0]]);
      if (table.length === 1 << size && size < 12) size++;
      previous = entry;
    }
    frames.push(pixels);
  }
  return frames;
}

test("frames survive being written and read back", () => {
  const flat = new Uint8Array(120 * 120).fill(7);
  let seed = 1;
  const noisy = flat.map(() => (seed = (seed * 16807) % 2147483647) % 216);
  const gif = encodeGif([flat, noisy], 120, 120, 80);
  assert.equal(Buffer.from(gif.slice(0, 6)).toString(), "GIF89a");
  const frames = decodeFrames(gif);
  assert.equal(frames.length, 2);
  assert.deepEqual(frames[0], [...flat]);
  assert.deepEqual(frames[1], [...noisy]);
});

test("maps canvas pixels to the nearest colour", () => {
  assert.deepEqual([...toColourIndexes(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]))], [215, 0]);
  assert.equal(colourIndex(0, 102, 153), 15);
});
