import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import vm from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const source = await readFile(new URL("../components/santa-chat.tsx", import.meta.url), "utf8");
const compiled = ts.transpile(source, {
  module: ts.ModuleKind.CommonJS,
  target: ts.ScriptTarget.ES2022,
  jsx: ts.JsxEmit.ReactJSX,
  esModuleInterop: true,
});
const require = createRequire(import.meta.url);
const exports = {};
const empty = () => null;
const dependencies = {
  "next/link": ({ children }) => children,
  "lucide-react": { ArrowLeft: empty, Send: empty, Sparkles: empty, Trash2: empty },
  "@/components/appearance-settings": {
    AppearanceProvider: ({ children }) => children,
    AppearanceSettings: empty,
  },
  "@/components/holiday-features": { useHoliday: () => "christmas" },
  "@/lib/santa-chat": { isSavedSantaHistory: Array.isArray },
};
vm.runInNewContext(compiled, {
  exports,
  console,
  require: (name) => name in dependencies ? dependencies[name] : require(name),
});

test("Santa message can be drafted while saved history loads, but not sent", () => {
  const html = renderToStaticMarkup(createElement(exports.SantaChat, { userId: "user" }));
  const input = html.match(/<input[^>]*aria-label="Message Santa"[^>]*>/)?.[0];
  const send = html.match(/<button[^>]*aria-label="Send message"[^>]*>/)?.[0];
  assert.ok(input);
  assert.doesNotMatch(input, /\sdisabled(?:=|\s|>)/);
  assert.ok(send);
  assert.match(send, /\sdisabled(?:=|\s|>)/);
  assert.match(html, /sending is unavailable until your saved conversation loads/);
});
