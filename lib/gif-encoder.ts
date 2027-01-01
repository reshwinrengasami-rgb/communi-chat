/** Every GIF uses the same 216 colours: six steps each of red, green and blue. */
export function colourIndex(red: number, green: number, blue: number): number {
  return Math.round(red / 51) * 36 + Math.round(green / 51) * 6 + Math.round(blue / 51);
}

/** Converts canvas pixels (red, green, blue, alpha) to colour numbers. */
export function toColourIndexes(pixels: Uint8ClampedArray): Uint8Array {
  const indexes = new Uint8Array(pixels.length / 4);
  for (let i = 0; i < indexes.length; i++) {
    indexes[i] = colourIndex(pixels[i * 4], pixels[i * 4 + 1], pixels[i * 4 + 2]);
  }
  return indexes;
}

const minimumCodeSize = 8;
const clearCode = 256;
const endCode = 257;

function compress(indexes: Uint8Array): number[] {
  const bytes: number[] = [];
  let bits = 0;
  let bitCount = 0;
  let codeSize = minimumCodeSize + 1;
  let nextCode = endCode + 1;
  let table = new Map<number, number>();

  function emit(code: number) {
    bits |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      bytes.push(bits & 255);
      bits >>>= 8;
      bitCount -= 8;
    }
  }

  emit(clearCode);
  let current = indexes[0];
  for (let i = 1; i < indexes.length; i++) {
    const key = (current << 8) | indexes[i];
    const known = table.get(key);
    if (known !== undefined) {
      current = known;
      continue;
    }
    emit(current);
    if (nextCode === 4096) {
      emit(clearCode);
      nextCode = endCode + 1;
      codeSize = minimumCodeSize + 1;
      table = new Map();
    } else {
      if (nextCode >= 1 << codeSize) codeSize++;
      table.set(key, nextCode++);
    }
    current = indexes[i];
  }
  emit(current);
  emit(endCode);
  if (bitCount > 0) bytes.push(bits & 255);
  return bytes;
}

/** Builds a GIF that repeats forever. Each frame holds one colour number per pixel. */
export function encodeGif(
  frames: Uint8Array[],
  width: number,
  height: number,
  delayMs: number,
): Uint8Array<ArrayBuffer> {
  const bytes: number[] = [];
  const text = (value: string) => {
    for (const character of value) bytes.push(character.charCodeAt(0));
  };
  const short = (value: number) => bytes.push(value & 255, value >> 8);

  text("GIF89a");
  short(width);
  short(height);
  bytes.push(0xf7, 0, 0);
  for (let i = 0; i < 256; i++) {
    if (i < 216) bytes.push(Math.floor(i / 36) * 51, (Math.floor(i / 6) % 6) * 51, (i % 6) * 51);
    else bytes.push(0, 0, 0);
  }
  bytes.push(0x21, 0xff, 11);
  text("NETSCAPE2.0");
  bytes.push(3, 1, 0, 0, 0);

  for (const frame of frames) {
    bytes.push(0x21, 0xf9, 4, 0);
    short(Math.round(delayMs / 10));
    bytes.push(0, 0, 0x2c, 0, 0, 0, 0);
    short(width);
    short(height);
    bytes.push(0, minimumCodeSize);
    const data = compress(frame);
    for (let i = 0; i < data.length; i += 255) {
      const block = data.slice(i, i + 255);
      bytes.push(block.length, ...block);
    }
    bytes.push(0);
  }
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}
