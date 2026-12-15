import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";
import * as relay from "../server/drawing-relay.mjs";

const source = await readFile(new URL("../app/api/drawing-relay/[channelId]/route.ts", import.meta.url), "utf8");
const compiled = ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
const modelSource = await readFile(new URL("../models/DrawingRoom.ts", import.meta.url), "utf8");
const modelCode = ts.transpile(modelSource, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 });
const modelExports = {};
vm.runInNewContext(modelCode, { exports: modelExports, require: createRequire(import.meta.url) });
const DrawingRoom = modelExports.default;

function createRoute() {
  let userId = "alice";
  let now = 100000;
  let members = ["alice", "bob", "charlie", "david"];
  const rooms = new Map();
  const presences = new Map();
  const clone = (value) => value == null ? null : structuredClone(value);
  class GroupAccessError extends Error {}
  class FakeDate extends Date {
    constructor(value) { super(value === undefined ? now : value); }
    static now() { return now; }
  }
  const roomModel = {
    findById: (id) => ({ lean: async () => clone(rooms.get(id)) }),
    create: async (value) => {
      if (rooms.has(value._id)) throw { code: 11000 };
      await new DrawingRoom(value).validate();
      rooms.set(value._id, clone(value));
    },
    findOneAndUpdate: (filter, update) => ({ lean: async () => {
      const current = rooms.get(filter._id);
      if (!current || current.revision !== filter.revision) return null;
      const next = { ...current, ...clone(update.$set), revision: current.revision + 1 };
      rooms.set(filter._id, next);
      return clone(next);
    } }),
  };
  const presenceModel = {
    updateOne: async (filter, update, options) => {
      const current = presences.get(filter._id);
      const matches = current && (filter.sessionId
        ? current.sessionId === filter.sessionId
        : current.sessionId === filter.$or[0].sessionId || current.lastSeen < filter.$or[1].lastSeen.$lt);
      if (!matches && current && options?.upsert) throw { code: 11000 };
      if (!matches && !options?.upsert) return { matchedCount: 0 };
      presences.set(filter._id, { ...current, ...clone(update.$set), _id: filter._id });
      return { matchedCount: matches ? 1 : 0 };
    },
    deleteOne: async (filter) => {
      const current = presences.get(filter._id);
      if (!current || current.sessionId !== filter.sessionId) return { deletedCount: 0 };
      presences.delete(filter._id);
      return { deletedCount: 1 };
    },
    find: (filter) => ({ lean: async () => [...presences.values()]
      .filter((entry) => entry.channelId === filter.channelId && entry.lastSeen >= filter.lastSeen.$gte)
      .map((entry) => ({ userId: entry.userId })) }),
  };
  const dependencies = {
    "node:crypto": { randomUUID },
    "@clerk/nextjs/server": { auth: async () => ({ userId }) },
    "stream-chat": { StreamChat: { getInstance: () => ({}) } },
    "@/lib/mongodb": { connectToDatabase: async () => {} },
    "@/models/DrawingPresence": { default: presenceModel },
    "@/models/DrawingRoom": { default: roomModel },
    "@/server/drawing-relay.mjs": relay,
    "@/server/snowball-auth.mjs": {
      GroupAccessError,
      authorizeGroupMember: async (_stream, id) => {
        if (!members.includes(id)) throw new GroupAccessError("not a member");
        return { id, name: id };
      },
    },
  };
  const exports = {};
  vm.runInNewContext(compiled, {
    exports, Response, TextDecoder, Date: FakeDate, console,
    process: { env: { NEXT_PUBLIC_STREAM_API_KEY: "test", STREAM_API_SECRET: "test" } },
    require: (name) => {
      if (!(name in dependencies)) throw new Error(`Unexpected dependency ${name}`);
      return dependencies[name];
    },
  });
  const sessions = new Map();
  return {
    post: (id, action, extra = {}) => {
      userId = id;
      if (!sessions.has(id)) sessions.set(id, randomUUID());
      const body = { action, sessionId: sessions.get(id), ...extra };
      return exports.POST(new Request("https://example.test", { method: "POST", body: JSON.stringify(body) }),
        { params: Promise.resolve({ channelId: "group" }) });
    },
    advance: (ms) => { now += ms; },
    members: (ids) => { members = ids; },
    expireSession: (id) => { presences.delete(JSON.stringify(["group", id])); },
  };
}

test("authenticated players join, submit privately and reveal using stored state", async () => {
  const route = createRoute();
  for (const id of ["alice", "bob", "charlie"]) {
    const response = await route.post(id, "join");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
  const started = (await (await route.post("alice", "start")).json()).state;
  assert.equal(started.phase, "playing");
  assert.equal((await route.post("david", "poll")).status, 409);
  assert.equal((await route.post("bob", "submit", { gameId: randomUUID(), step: 0, value: "stale" })).status, 400);
  const submissions = await Promise.all(
    [["alice", "A cat"], ["bob", "A tree"], ["charlie", "A bell"]].map(([id, value]) =>
      route.post(id, "submit", { gameId: started.gameId, step: 0, value })),
  );
  assert.ok(submissions.every((response) => response.status === 200));
  const bob = (await (await route.post("bob", "poll")).json()).state;
  assert.equal(bob.previous.value, "A cat");
  assert.deepEqual(bob.chains, []);
  const image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lxsAAAAASUVORK5CYII=";
  const oversized = `data:image/png;base64,${Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(65529)]).toString("base64")}`;
  assert.equal((await route.post("alice", "submit", { gameId: started.gameId, step: 1, value: oversized })).status, 400);
  for (const id of ["alice", "bob", "charlie"]) {
    assert.equal((await route.post(id, "submit", { gameId: started.gameId, step: 1, value: image })).status, 200);
  }
  for (const id of ["alice", "bob", "charlie"]) {
    assert.equal((await route.post(id, "submit", { gameId: started.gameId, step: 2, value: "A guess" })).status, 200);
  }
  const reveal = (await (await route.post("alice", "poll")).json()).state;
  assert.equal(reveal.phase, "reveal");
  assert.equal(reveal.chains.length, 3);
  assert.ok(reveal.chains.every((chain) => chain.steps.length === 3));
  const unchanged = await (await route.post("alice", "poll", {
    knownRevision: reveal.revision, knownGameId: reveal.gameId,
  })).json();
  assert.equal(unchanged.unchanged, true);
  assert.equal("state" in unchanged, false);
  route.members(["alice", "charlie"]);
  assert.equal((await route.post("bob", "poll")).status, 403);
  route.members(["alice", "bob", "charlie", "david"]);
  for (const id of ["alice", "bob", "charlie"]) assert.equal((await route.post(id, "leave")).status, 200);
  const next = (await (await route.post("david", "join")).json()).state;
  assert.equal(next.phase, "lobby");
  assert.deepEqual(next.chains, []);
});

test("concurrent joins are preserved and inactive players cancel a game", async () => {
  const route = createRoute();
  const joins = await Promise.all(["alice", "bob", "charlie"].map((id) => route.post(id, "join")));
  assert.ok(joins.every((response) => response.status === 200));
  assert.equal((await route.post("alice", "start")).status, 200);
  route.advance(46000);
  const response = await route.post("alice", "poll");
  const state = (await response.json()).state;
  assert.equal(state.phase, "lobby");
  assert.deepEqual(state.players.map((player) => player.id), ["alice"]);
  assert.match(state.notice, /canceled/);
});

test("separate tabs cannot replace an active player session", async () => {
  const route = createRoute();
  assert.equal((await route.post("alice", "join")).status, 200);
  assert.equal((await route.post("alice", "join", { sessionId: randomUUID() })).status, 409);
  assert.equal((await route.post("alice", "leave")).status, 200);
});

test("an expired session can rejoin without creating an invalid room", async () => {
  const route = createRoute();
  assert.equal((await route.post("alice", "join")).status, 200);
  route.expireSession("alice");
  const response = await route.post("alice", "poll");
  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, "SESSION_EXPIRED");
  const rejoined = await route.post("alice", "join");
  assert.equal(rejoined.status, 200);
  assert.equal((await rejoined.json()).state.players.length, 1);
});
