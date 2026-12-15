import test from "node:test";
import assert from "node:assert/strict";
import { createGame, createSoloGame, joinGame, movePlayer, startGame, throwSnowball, tickGame, updateSoloBots } from "./snowball-game.mjs";
import { authorizeGroupMember } from "../server/snowball-auth.mjs";

test("game access requires a verified user who belongs to the group", async () => {
  let members = [{ user_id: "alice", user: { username: "alice" } }];
  let channel = { is_group: true };
  const stream = { queryChannels: async (filter) => [{
      cid: filter.cid.$eq,
      data: channel,
      queryMembers: async () => ({ members }),
    }] };
  assert.deepEqual(await authorizeGroupMember(stream, "alice", "group"), { id: "alice", name: "alice" });
  members = [{ user_id: "bob" }];
  await assert.rejects(authorizeGroupMember(stream, "alice", "group"), /membership/);
  members = [{ user_id: "alice" }];
  channel = { member_count: 2 };
  await assert.rejects(authorizeGroupMember(stream, "alice", "direct"), /membership/);
});

test("snowballs score only against opponents and obey the throw cooldown", () => {
  const game = createGame();
  joinGame(game, "alice", "Alice");
  assert.throws(() => startGame(game, 1000), /two players/);
  joinGame(game, "bob", "Bob");
  assert.throws(() => joinGame(game, "bob", "Bob"), /already playing/);
  startGame(game, 1000);
  Object.assign(game.players.get("alice"), { x: 100, y: 100 });
  Object.assign(game.players.get("bob"), { x: 200, y: 100 });
  assert.equal(throwSnowball(game, "alice", { x: 200, y: 100 }, 1000), true);
  assert.equal(throwSnowball(game, "alice", { x: 200, y: 100 }, 1100), false);
  for (let i = 1; i <= 5; i++) tickGame(game, 50, 1000 + i * 50);
  assert.equal(game.players.get("alice").score, 1);
  assert.equal(game.players.get("bob").score, 0);
  assert.equal(game.snowballs.length, 0);
  assert.equal(throwSnowball(game, "alice", { x: 200, y: 100 }, 92000), false);
});

test("movement is bounded and ignores invalid input", () => {
  const game = createGame();
  joinGame(game, "alice", "Alice");
  joinGame(game, "bob", "Bob");
  startGame(game, 1000);
  Object.assign(game.players.get("alice"), { x: 25, y: 25 });
  movePlayer(game, "alice", { x: -100, y: -100 });
  tickGame(game, 100, 1100);
  assert.ok(game.players.get("alice").x >= 24);
  assert.ok(game.players.get("alice").y >= 24);
  movePlayer(game, "alice", { x: NaN, y: 1 });
  assert.ok(Number.isFinite(game.players.get("alice").x));
});

test("solo bots move and throw during a round without a server", () => {
  const game = createSoloGame();
  assert.equal(game.players.size, 5);
  updateSoloBots(game, 1000, () => 0.5);
  assert.equal(game.snowballs.length, 0);
  startGame(game, 1000);
  const bot = game.players.get("bot-0");
  const initialPosition = { x: bot.x, y: bot.y };
  updateSoloBots(game, 3000, () => 0.5);
  assert.equal(game.snowballs.length, 4);
  tickGame(game, 50, 3050);
  assert.notDeepEqual({ x: bot.x, y: bot.y }, initialPosition);
  updateSoloBots(game, 3100, () => 0.5);
  assert.equal(game.snowballs.length, 4);
  tickGame(game, 50, 91000);
  updateSoloBots(game, 91000, () => 0.5);
  assert.equal(game.snowballs.length, 0);
  startGame(game, 92000);
  assert.ok([...game.players.values()].every((player) => player.score === 0));
});

