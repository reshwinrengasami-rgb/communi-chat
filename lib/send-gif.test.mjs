import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./send-gif.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { sendGif } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

function channel(message) {
  const calls = [];
  return {
    calls,
    sendMessage: async ({ text }) => { calls.push(text); return { message }; },
    sendAction: async (id, data) => { calls.push([id, data]); },
  };
}

test("confirms the private Giphy preview so the GIF reaches the chat", async () => {
  const chat = channel({
    id: "m1",
    type: "ephemeral",
    attachments: [{ actions: [
      { name: "image_action", value: "send" },
      { name: "image_action", value: "shuffle" },
      { name: "image_action", value: "cancel" },
    ] }],
  });
  assert.equal(await sendGif(chat, " happy birthday "), true);
  assert.deepEqual(chat.calls, ["/giphy happy birthday", ["m1", { image_action: "send" }]]);
});

test("reports when Giphy finds nothing", async () => {
  const chat = channel({ id: "m2", type: "ephemeral", attachments: [] });
  assert.equal(await sendGif(chat, "zzzz"), false);
  assert.equal(chat.calls.length, 1);
});
