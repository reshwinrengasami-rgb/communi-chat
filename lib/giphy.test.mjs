import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./giphy.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { giphyUrl, parseGifs } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

test("only asks Giphy for GIFs rated G", () => {
  const search = new URL(giphyUrl("key", " hello "));
  assert.equal(search.pathname, "/v1/gifs/search");
  assert.equal(search.searchParams.get("q"), "hello");
  assert.equal(search.searchParams.get("rating"), "g");
  const trending = new URL(giphyUrl("key", "  "));
  assert.equal(trending.pathname, "/v1/gifs/trending");
  assert.equal(trending.searchParams.get("rating"), "g");
});

test("keeps only usable GIFs hosted by Giphy", () => {
  const gif = (id, url) => ({ id, title: "", url: "https://giphy.com/gifs/a", images: { fixed_width: { url } } });
  const gifs = parseGifs({ data: [gif("a", "https://media1.giphy.com/a.gif"), gif("b", "https://example.com/b.gif"), {}] });
  assert.deepEqual(gifs, [{
    id: "a",
    title: "GIF",
    previewUrl: "https://media1.giphy.com/a.gif",
    url: "https://media1.giphy.com/a.gif",
    pageUrl: "https://giphy.com/gifs/a",
  }]);
  assert.deepEqual(parseGifs(null), []);
});
