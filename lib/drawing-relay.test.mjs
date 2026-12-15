import test from "node:test";
import assert from "node:assert/strict";
import { createRelay, expireRelay, joinRelay, leaveRelay, relayForUser, startRelay, submitRelay } from "../server/drawing-relay.mjs";

const image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lxsAAAAASUVORK5CYII=";

test("each player sees only the previous step until the chains are revealed", () => {
  const game = createRelay();
  for (const id of ["alice", "bob", "charlie"]) joinRelay(game, id, id);
  startRelay(game, 1000);
  submitRelay(game, "alice", 0, "A cat", 1100);
  submitRelay(game, "bob", 0, "A tree", 1100);
  assert.deepEqual(relayForUser(game, "bob", 1100).chains, []);
  submitRelay(game, "charlie", 0, "A bell", 1100);
  assert.equal(relayForUser(game, "bob", 1100).previous.value, "A cat");
  assert.throws(() => submitRelay(game, "alice", 0, "late", 1200), /ended/);
  assert.throws(() => submitRelay(game, "alice", 1, "invalid image", 1200), /invalid/);
  for (const id of ["alice", "bob", "charlie"]) submitRelay(game, id, 1, image, 1200);
  assert.equal(relayForUser(game, "charlie", 1200).previous.kind, "drawing");
  for (const id of ["alice", "bob", "charlie"]) submitRelay(game, id, 2, "A guess", 1300);
  const revealed = relayForUser(game, "alice", 1300);
  assert.equal(revealed.phase, "reveal");
  assert.equal(revealed.chains.length, 3);
  assert.ok(revealed.chains.every((chain) => chain.steps.length === 3 &&
    new Set(chain.steps.map((step) => step.author)).size === 3));
});

test("timeout advances missing submissions and leaving cancels an active game", () => {
  const game = createRelay();
  for (const id of ["alice", "bob", "charlie"]) joinRelay(game, id, id);
  startRelay(game, 1000);
  submitRelay(game, "alice", 0, "A cat", 1001);
  assert.equal(expireRelay(game, 91000), true);
  assert.equal(game.step, 1);
  assert.equal(relayForUser(game, "alice", 91000).previous.value, "");
  assert.equal(leaveRelay(game, "bob"), true);
  assert.equal(game.phase, "lobby");
  assert.deepEqual(game.chains, []);
});

