import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("./mongodb.ts", import.meta.url), "utf8");
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true });

test("a failed database connection can be retried", async () => {
  let attempts = 0;
  const connection = {};
  const mongoose = {
    connect: async () => {
      attempts++;
      if (attempts === 1) throw new Error("temporary failure");
      return connection;
    },
  };
  const exports = {};
  const global = {};
  vm.runInNewContext(compiled, {
    exports,
    global,
    process: { env: { MONGODB_URI: "mongodb://example.test/test" } },
    require: (name) => {
      if (name !== "mongoose") throw new Error(`Unexpected dependency ${name}`);
      return mongoose;
    },
  });

  await assert.rejects(exports.connectToDatabase(), /temporary failure/);
  assert.equal(await exports.connectToDatabase(), connection);
  assert.equal(await exports.connectToDatabase(), connection);
  assert.equal(attempts, 2);
});
