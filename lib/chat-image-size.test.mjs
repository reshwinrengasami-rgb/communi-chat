import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./chat-image-size.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { chatImageSize } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

test("GIFs keep their original file and photos are resized", (t) => {
  globalThis.getComputedStyle = () => ({ maxHeight: "300px", height: "auto", maxWidth: "300px" });
  t.after(() => delete globalThis.getComputedStyle);
  const gif = "https://cdn.example.com/images/a.communichat.gif?sig=1&ow=200&oh=200";
  assert.equal(chatImageSize({ image_url: gif }, {}).url, gif);
  const photo = new URL(chatImageSize({ image_url: "https://cdn.example.com/a.jpg?sig=1&ow=400&oh=200" }, {}).url);
  assert.equal(photo.searchParams.get("sig"), "1");
  assert.equal(photo.searchParams.get("h"), "600");
  assert.equal(photo.searchParams.get("w"), "1200");
});
