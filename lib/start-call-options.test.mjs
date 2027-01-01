import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

test("outgoing calls ring without the incompatible notify option", async () => {
  const source = await readFile(new URL("../components/chat-dashboard.tsx", import.meta.url), "utf8");
  const file = ts.createSourceFile("chat-dashboard.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let options;
  function visit(node) {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.expression.getText(file) === "call" &&
      node.expression.name.text === "getOrCreate"
    ) {
      assert.equal(options, undefined, "expected one call creation request");
      options = node.arguments[0];
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  assert.ok(options && ts.isObjectLiteralExpression(options));
  const fields = new Map(
    options.properties
      .filter(ts.isPropertyAssignment)
      .map((property) => [property.name.getText(file), property.initializer.getText(file)]),
  );
  assert.equal(fields.get("ring"), "true");
  assert.notEqual(fields.get("notify"), "true");
  assert.equal(fields.get("video"), "videoEnabled");
  assert.match(fields.get("data") ?? "", /channel\.state\.members/);
  assert.match(fields.get("data") ?? "", /audioOnly:\s*!videoEnabled/);
  assert.match(fields.get("data") ?? "", /camera_default_on:\s*false/);
  assert.match(fields.get("data") ?? "", /target_resolution:\s*\{\s*width:\s*640,\s*height:\s*480\s*\}/);
  assert.match(fields.get("data") ?? "", /ring:\s*ringSettings/);
  const ring = source.match(/const ringSettings = \{([^}]*)\}/)?.[1] ?? "";
  for (const name of ["auto_cancel_timeout_ms", "incoming_call_timeout_ms", "missed_call_timeout_ms"]) {
    const value = Number(ring.match(new RegExp(`${name}: ([\\d_]+)`))?.[1].replaceAll("_", ""));
    assert.ok(value >= 45_000, `${name} must leave time to open a closed app`);
  }
});
