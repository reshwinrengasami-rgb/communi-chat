import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./shown-username.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { shownUsername } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

test("shows the capital letters the owner chose", () => {
  assert.equal(shownUsername({ username: "bobby_lee", unsafeMetadata: { shownUsername: "Bobby_Lee" } }), "Bobby_Lee");
  assert.equal(shownUsername({ username: "bobby_lee", unsafe_metadata: { shownUsername: "bobby_Lee" } }), "bobby_Lee");
});

test("ignores anything that is not the same username", () => {
  assert.equal(shownUsername({ username: "bobby", unsafeMetadata: { shownUsername: "Alice" } }), "bobby");
  assert.equal(shownUsername({ username: "bobby", unsafeMetadata: { shownUsername: 7 } }), "bobby");
  assert.equal(shownUsername({ username: "bobby", unsafeMetadata: {} }), "bobby");
  assert.equal(shownUsername({ username: null, unsafeMetadata: { shownUsername: "Bobby" } }), "");
});
