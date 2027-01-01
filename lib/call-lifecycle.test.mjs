import assert from "node:assert/strict";
import { test } from "node:test";
import { hangUp, isCallOver, recoverableCall } from "./call-lifecycle.ts";

function call({ mine = false, remote = [], session = {}, ...state } = {}) {
  const steps = [];
  return {
    steps,
    isCreatedByMe: mine,
    state: {
      createdBy: { id: "caller" },
      remoteParticipants: remote,
      session: { accepted_by: {}, rejected_by: {}, participants: [{ user: { id: "caller" } }], ...session },
      ...state,
    },
    endCall: async () => { steps.push("end"); },
    leave: async () => { steps.push("leave"); },
  };
}

test("hanging up an unanswered outgoing call stops it ringing", async () => {
  const c = call({ mine: true });
  await hangUp(c);
  assert.deepEqual(c.steps, ["end", "leave"]);
});

test("leaving does not end a call that others are in, or someone else's call", async () => {
  for (const c of [call({ mine: true, remote: [{}] }), call()]) {
    await hangUp(c);
    assert.deepEqual(c.steps, ["leave"]);
  }
});

test("ended, cancelled, declined and empty calls are not offered again", () => {
  assert.equal(isCallOver(call({ endedAt: new Date() })), true);
  assert.equal(isCallOver(call({ session: { rejected_by: { caller: "now" } } })), true);
  const over = [
    call({ mine: true }),
    call({ endedAt: new Date() }),
    call({ session: { rejected_by: { me: "now" } } }),
    call({ session: { participants: [] } }),
    call({ session: { participants: [{ user: { id: "me" } }] } }),
  ];
  assert.equal(recoverableCall(over, "me"), null);
});

test("an answered call is offered without ringing again", () => {
  const fresh = call();
  assert.deepEqual(recoverableCall([fresh], "me"), { call: fresh, alreadyAnswered: false });
  const answered = call({ session: { accepted_by: { me: "now" } } });
  assert.deepEqual(recoverableCall([answered], "me"), { call: answered, alreadyAnswered: true });
});
