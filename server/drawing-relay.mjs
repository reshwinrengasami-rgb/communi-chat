const ROUND_MS = 90000;
const MAX_PLAYERS = 8;
const MAX_IMAGE_BYTES = 64 * 1024;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function createRelay() {
  return { players: new Map(), phase: "lobby", order: [], chains: [], step: 0, submitted: new Set(), deadline: null };
}

export function joinRelay(game, id, name) {
  if (game.phase === "playing") throw new Error("Wait for the current game to finish.");
  if (game.players.has(id)) throw new Error("You are already playing in this group.");
  if (game.players.size >= MAX_PLAYERS) throw new Error("This game already has eight players.");
  game.players.set(id, { id, name });
}

export function startRelay(game, now) {
  if (game.phase === "playing") throw new Error("A game is already in progress.");
  if (game.players.size < 3) throw new Error("At least three players must join.");
  game.order = [...game.players.keys()];
  game.chains = game.order.map((owner) => ({ owner, steps: [] }));
  game.phase = "playing";
  game.step = 0;
  game.submitted = new Set();
  game.deadline = now + ROUND_MS;
}

function chainFor(game, userId) {
  const index = game.order.indexOf(userId);
  if (index < 0) throw new Error("You are not in this game.");
  return game.chains[(index - game.step + game.order.length) % game.order.length];
}

function advance(game, now) {
  if (game.submitted.size !== game.order.length) return;
  game.step++;
  game.submitted = new Set();
  if (game.step >= game.order.length) {
    game.phase = "reveal";
    game.deadline = null;
  } else {
    game.deadline = now + ROUND_MS;
  }
}

function validImage(value) {
  if (typeof value !== "string" || value.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 22) return false;
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return false;
  const bytes = Buffer.from(match[1], "base64");
  return bytes.length <= MAX_IMAGE_BYTES && bytes.toString("base64") === match[1] &&
    bytes.subarray(0, 8).equals(pngSignature);
}

export function submitRelay(game, userId, step, value, now) {
  if (game.phase !== "playing") throw new Error("There is no active round.");
  if (step !== game.step || !game.deadline || now >= game.deadline) throw new Error("This round has ended. Wait for the next round.");
  if (game.submitted.has(userId)) throw new Error("You already submitted this round.");
  const chain = chainFor(game, userId);
  const kind = game.step % 2 === 0 ? "text" : "drawing";
  if (kind === "text") {
    if (typeof value !== "string" || !value.trim() || value.trim().length > 150) {
      throw new Error("Enter a phrase of up to 150 characters.");
    }
    value = value.trim();
  } else if (!validImage(value)) {
    throw new Error("The drawing is invalid or too large.");
  }
  chain.steps.push({ author: userId, kind, value });
  game.submitted.add(userId);
  advance(game, now);
}

export function expireRelay(game, now) {
  if (game.phase !== "playing" || !game.deadline || now < game.deadline) return false;
  for (const id of game.order) {
    if (!game.submitted.has(id)) {
      chainFor(game, id).steps.push({ author: id, kind: game.step % 2 === 0 ? "text" : "drawing", value: "" });
      game.submitted.add(id);
    }
  }
  advance(game, now);
  return true;
}

export function relayForUser(game, userId, now) {
  const playing = game.phase === "playing" && game.order.includes(userId);
  const previous = playing && game.step > 0 ? chainFor(game, userId).steps[game.step - 1] : null;
  return {
    phase: game.phase,
    players: [...game.players.values()],
    step: game.step,
    totalSteps: game.order.length,
    submitted: game.submitted.has(userId),
    submittedCount: game.submitted.size,
    task: playing ? (game.step % 2 === 0 ? "text" : "drawing") : null,
    previous,
    secondsRemaining: game.deadline ? Math.max(0, Math.ceil((game.deadline - now) / 1000)) : 0,
    chains: game.phase === "reveal" ? game.chains : [],
  };
}

export function leaveRelay(game, id) {
  game.players.delete(id);
  if (game.phase === "playing") {
    game.phase = "lobby";
    game.order = [];
    game.chains = [];
    game.submitted = new Set();
    game.deadline = null;
    game.step = 0;
    return true;
  }
  return false;
}
