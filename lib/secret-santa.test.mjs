import test from "node:test";
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

const domainSource = await readFile(new URL("./secret-santa.ts", import.meta.url), "utf8");
const domainCode = ts.transpile(domainSource, { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 });
const { createAssignments, exchangeForUser } = await import(`data:text/javascript;base64,${Buffer.from(domainCode).toString("base64")}`);

test("the draw assigns everyone a different, unique recipient", () => {
  for (let count = 2; count <= 20; count++) {
    const ids = Array.from({ length: count }, (_, index) => `user-${index}`);
    for (let attempt = 0; attempt < 20; attempt++) {
      const assignments = createAssignments(ids, randomInt);
      assert.equal(new Set(assignments.map((item) => item.recipientId)).size, count);
      assert.ok(assignments.every((item) => item.giverId !== item.recipientId));
    }
  }
  assert.throws(() => createAssignments(["one"], randomInt), /two different/);
  assert.throws(() => createAssignments(["one", "one"], randomInt), /two different/);
});

const source = await readFile(new URL("../app/api/secret-santa/[channelId]/route.ts", import.meta.url), "utf8");
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });

function createRoute() {
  let userId = "alice";
  let record = null;
  let conflict = false;
  let members = ["alice", "bob", "charlie"];
  class GroupAccessError extends Error {}
  const clone = (value) => value === null ? null : structuredClone(value);
  const model = {
    create: async (value) => { record = { ...value, participants: [], assignments: [], announced: false, revision: 0 }; },
    findById: () => ({ lean: async () => clone(record) }),
    findOneAndUpdate: (filter, update) => ({ lean: async () => {
      if (conflict || !record || filter.revision !== record.revision) return null;
      record = { ...record, ...clone(update.$set), revision: record.revision + 1 };
      return clone(record);
    } }),
  };
  const stream = { channel: () => ({
    queryMembers: async () => ({ members: members.map((id) => ({ user_id: id })) }),
  }) };
  const dependencies = {
    "node:crypto": { randomInt },
    "@clerk/nextjs/server": { auth: async () => ({ userId }) },
    "stream-chat": { StreamChat: { getInstance: () => stream } },
    "@/lib/mongodb": { connectToDatabase: async () => {} },
    "@/lib/secret-santa": { createAssignments, exchangeForUser },
    "@/models/SecretSanta": { default: model },
    "@/server/snowball-auth.mjs": {
      GroupAccessError,
      authorizeGroupMember: async (_stream, id) => {
        if (!members.includes(id)) throw new GroupAccessError("not a member");
      },
    },
  };
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, Response, Buffer, TextDecoder, console,
    process: { env: { NEXT_PUBLIC_STREAM_API_KEY: "test", STREAM_API_SECRET: "test" } },
    require: (name) => {
      if (!(name in dependencies)) throw new Error(`Unexpected dependency ${name}`);
      return dependencies[name];
    },
  });
  const context = { params: Promise.resolve({ channelId: "group" }) };
  return {
    get: () => exports.GET(new Request("https://example.test"), context),
    post: (body) => exports.POST(new Request("https://example.test", { method: "POST", body: JSON.stringify(body) }), context),
    user: (id) => { userId = id; },
    members: (ids) => { members = ids; },
    conflict: () => { conflict = true; },
  };
}

function participant(firstName) {
  return { firstName, lastName: "Example", wishes: Array.from({ length: 5 }, (_, index) => ({ text: `Wish ${index + 1}`, image: "" })) };
}

test("only each giver sees their own recipient; organizer controls draw and announcement", async () => {
  const route = createRoute();
  assert.equal((await route.post({ action: "create" })).status, 200);
  assert.equal((await route.post({ action: "join", participant: participant("Alice") })).status, 200);
  route.user("bob");
  const invalid = participant("Bob");
  invalid.wishes[0].image = "data:image/png;base64,AAAA";
  assert.equal((await route.post({ action: "join", participant: invalid })).status, 400);
  assert.equal((await route.post({ action: "join", participant: participant("Bob") })).status, 200);
  assert.equal((await route.post({ action: "draw" })).status, 403);
  route.user("alice");
  const alice = await (await route.post({ action: "draw" })).json();
  assert.equal(alice.exchange.recipient.firstName, "Bob");
  assert.equal("assignments" in alice.exchange, false);
  assert.deepEqual(alice.exchange.announcedNames, []);
  route.user("bob");
  const bobResponse = await route.get();
  assert.equal(bobResponse.headers.get("cache-control"), "private, no-store");
  const bob = await bobResponse.json();
  assert.equal(bob.exchange.recipient.firstName, "Alice");
  route.user("charlie");
  const other = await (await route.get()).json();
  assert.equal(other.exchange.recipient, null);
  assert.equal(other.exchange.own, null);
  assert.deepEqual(other.exchange.announcedNames, []);
  route.user("alice");
  const announced = await (await route.post({ action: "announce" })).json();
  assert.deepEqual(announced.exchange.announcedNames.sort(), ["Alice Example", "Bob Example"]);
  route.user("outsider");
  assert.equal((await route.get()).status, 403);
});

test("draw rejects former members and concurrent changes", async () => {
  const route = createRoute();
  await route.post({ action: "create" });
  await route.post({ action: "join", participant: participant("Alice") });
  route.user("bob");
  await route.post({ action: "join", participant: participant("Bob") });
  route.user("alice");
  route.members(["alice"]);
  assert.equal((await route.post({ action: "draw" })).status, 409);
  route.members(["alice", "bob"]);
  route.conflict();
  assert.equal((await route.post({ action: "draw" })).status, 409);
});
