import test from "node:test";
import assert from "node:assert/strict";
import { isSavedSantaHistory } from "./santa-chat.ts";

test("saved history permits empty and longer replies but rejects malformed or oversized history", () => {
  assert.equal(isSavedSantaHistory([]), true);
  assert.equal(isSavedSantaHistory([{ role: "assistant", content: "x".repeat(2000) }]), true);
  assert.equal(isSavedSantaHistory([{ role: "assistant", content: "x".repeat(2001) }]), false);
  assert.equal(isSavedSantaHistory(Array(101).fill({ role: "user", content: "Hi" })), false);
  assert.equal(isSavedSantaHistory([{ role: "system", content: "Hi" }]), false);
});

test("rejects invalid roles and empty or oversized messages", () => {
  assert.equal(isSavedSantaHistory([{ role: "system", content: "Hi" }]), false);
  assert.equal(isSavedSantaHistory([{ role: "user", content: " " }]), false);
  assert.equal(isSavedSantaHistory([null]), false);
});
