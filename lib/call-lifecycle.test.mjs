import assert from "node:assert/strict";
import { test } from "node:test";
import { hangUp, hungUpEvent, isCallOver, recoverableCall } from "./call-lifecycle.ts";

function call({ mine = false, remote = [], members = 2, canEnd = true, session = {}, ...state } = {}) {
  const steps = [];
  return {
    steps,
    isCreatedByMe: mine,
    state: {
      createdBy: { id: "caller" },
      remoteParticipants: remote,
      members: Array(members).fill({}),
      session: { accepted_by: {}, rejected_by: {}, participants: [{ user: { id: "caller" } }], ...session },
      ...state,
    },
    endCall: async () => {
      if (!canEnd) throw new Error("not allowed");
      steps.push("end");
    },
    reject: async (reason) => { steps.push(reason); },
    sendCustomEvent: async ({ type }) => { steps.push(type); },
    leave: async () => { steps.push("leave"); },
  };
}

test("hanging up an unanswered outgoing call stops it ringing", async () => {
  const c = call({ mine: true });
  await hangUp(c);
  assert.deepEqual(c.steps, ["end", "leave"]);
});

test("hanging up a one-to-one call ends it for both people", async () => {
  for (const mine of [true, false]) {
    const allowed = call({ mine, remote: [{}] });
    await hangUp(allowed);
    assert.deepEqual(allowed.steps, ["end", "leave"]);
    const refused = call({ mine, remote: [{}], canEnd: false });
    await hangUp(refused);
    assert.deepEqual(refused.steps, [hungUpEvent, "leave"]);
  }
});

test("an unanswered call is cancelled when ending it is not allowed", async () => {
  const c = call({ mine: true, canEnd: false });
  await hangUp(c);
  assert.deepEqual(c.steps, ["cancel", "leave"]);
});

test("a hang-up that gets no reply still leaves the call", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const c = call({ remote: [{}] });
  c.endCall = () => new Promise(() => {});
  const done = hangUp(c);
  t.mock.timers.tick(3000);
  await done;
  assert.deepEqual(c.steps, ["leave"]);
});

test("leaving a group call does not end it for the others", async () => {
  for (const c of [call({ mine: true, members: 3, remote: [{}] }), call({ members: 3, remote: [{}, {}] })]) {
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
