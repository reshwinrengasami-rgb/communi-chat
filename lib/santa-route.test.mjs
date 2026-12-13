import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";
import { isSavedSantaHistory } from "./santa-chat.ts";

const source = await readFile(new URL("../app/api/santa/route.ts", import.meta.url), "utf8");
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });

function createRoute(userId, store = new Map(), generate = async () => "Ho ho ho!", modelAvailable = true) {
  let modelLoads = 0;
  const dependencies = {
    "@clerk/nextjs/server": { auth: async () => ({ userId }) },
    "@huggingface/transformers": { pipeline: async () => {
      modelLoads++;
      return async (history) => [
        { generated_text: [...history, { role: "assistant", content: await generate() }] },
      ];
    } },
    "@/lib/mongodb": { connectToDatabase: async () => {} },
    "@/lib/santa-chat": { isSavedSantaHistory },
    "@/models/SantaConversation": { default: {
      findOne: (filter) => ({ lean: async () => store.get(filter.userId) ?? null }),
      deleteOne: async (filter) => { store.delete(filter.userId); },
      findOneAndUpdate: (filter, update, options) => ({ lean: async () => {
        let record = store.get(filter.userId);
        if (options.upsert && !record) {
          record = { _id: Symbol(), userId: filter.userId, messages: [], revision: 0 };
          store.set(filter.userId, record);
        }
        if (!options.upsert) {
          if (!record || record._id !== filter._id || record.revision !== filter.revision) return null;
          record.messages = [...record.messages, ...update.$push.messages.$each].slice(-100);
          record.revision++;
        }
        return { ...record, messages: [...record.messages] };
      } }),
    } },
  };
  const exports = {};
  vm.runInNewContext(compiled, { exports, console, Response, require: (name) => {
    if (name === "@huggingface/transformers" && !modelAvailable) throw new Error("Model runtime unavailable");
    if (!(name in dependencies)) throw new Error(`Unexpected dependency ${name}`);
    return dependencies[name];
  } });
  return { ...exports, modelLoads: () => modelLoads };
}

function post(message) {
  return new Request("https://example.test/api/santa", {
    method: "POST",
    body: JSON.stringify({ message }),
  });
}

test("Santa endpoints require sign-in and reject invalid messages", async () => {
  const anonymous = createRoute(null);
  assert.equal((await anonymous.GET()).status, 401);
  assert.equal((await anonymous.POST(post("Hello"))).status, 401);
  assert.equal((await anonymous.DELETE()).status, 401);
  const route = createRoute("alice");
  assert.equal((await route.POST(post(" "))).status, 400);
  assert.equal((await route.POST(post("x".repeat(501)))).status, 400);
});

test("Santa history is saved per account and can be cleared", async () => {
  const store = new Map();
  const alice = createRoute("alice", store);
  const bob = createRoute("bob", store);
  const sent = await alice.POST(post("Hello Santa"));
  assert.equal(sent.status, 200);
  assert.deepEqual((await sent.json()).messages.map((item) => item.content), ["Hello Santa", "Ho ho ho!"]);
  assert.equal((await (await bob.GET()).json()).messages.length, 0);
  assert.equal((await (await alice.GET()).json()).messages.length, 2);
  assert.equal((await alice.DELETE()).status, 200);
  assert.equal((await (await alice.GET()).json()).messages.length, 0);
});

test("loading Santa history does not require the model runtime", async () => {
  const alice = createRoute("alice", new Map(), undefined, false);
  assert.equal((await alice.GET()).status, 200);
  assert.equal(alice.modelLoads(), 0);
  assert.equal((await alice.POST(post("Hello"))).status, 500);
});

test("sending a Santa message loads and reuses the model", async () => {
  const alice = createRoute("alice");
  assert.equal((await alice.GET()).status, 200);
  assert.equal(alice.modelLoads(), 0);
  assert.equal((await alice.POST(post("Hello"))).status, 200);
  assert.equal((await alice.POST(post("Hello again"))).status, 200);
  assert.equal(alice.modelLoads(), 1);
});

test("clearing during generation does not restore the conversation", async () => {
  const store = new Map();
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  let started;
  const generationStarted = new Promise((resolve) => { started = resolve; });
  const alice = createRoute("alice", store, async () => { started(); await pending; return "Ho ho ho!"; });
  const result = alice.POST(post("Hello"));
  await generationStarted;
  await alice.DELETE();
  release();
  assert.equal((await result).status, 409);
  assert.equal(store.has("alice"), false);
});
