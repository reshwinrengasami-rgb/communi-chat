export const WIDTH = 1000;
export const HEIGHT = 600;
const PLAYER_RADIUS = 24;
const SNOWBALL_SPEED = 450;
const PLAYER_SPEED = 190;
const ROUND_MS = 90000;

function spawn(index) {
  const angle = (index * 2.4) % (Math.PI * 2);
  return { x: WIDTH / 2 + Math.cos(angle) * 210, y: HEIGHT / 2 + Math.sin(angle) * 170 };
}

export function createGame() {
  return { players: new Map(), snowballs: [], startedAt: null, endsAt: null, nextBall: 0 };
}

export function joinGame(game, id, name) {
  if (game.players.has(id)) throw new Error("You are already playing in this group.");
  if (game.players.size >= 20) throw new Error("This game already has 20 players.");
  const position = spawn(game.players.size);
  game.players.set(id, { id, name, ...position, dx: 0, dy: 0, destination: null, score: 0, lastShot: 0, invulnerableUntil: 0 });
}

export function startGame(game, now) {
  if (game.players.size < 2) throw new Error("At least two players must join.");
  if (game.endsAt && now < game.endsAt) throw new Error("A round is already in progress.");
  let index = 0;
  for (const player of game.players.values()) {
    Object.assign(player, spawn(index++), { score: 0, dx: 0, dy: 0, destination: null, lastShot: 0, invulnerableUntil: 0 });
  }
  game.snowballs = [];
  game.startedAt = now;
  game.endsAt = now + ROUND_MS;
}

export function movePlayer(game, id, input) {
  const player = game.players.get(id);
  if (!player || !input || typeof input !== "object") return;
  const { x, y } = input;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  const length = Math.hypot(x, y);
  player.destination = null;
  player.dx = length ? x / Math.max(1, length) : 0;
  player.dy = length ? y / Math.max(1, length) : 0;
}

export function movePlayerTo(game, id, target, now) {
  const player = game.players.get(id);
  if (!player || !game.endsAt || now >= game.endsAt || !target ||
      !Number.isFinite(target.x) || !Number.isFinite(target.y)) return false;
  player.destination = {
    x: Math.min(WIDTH - PLAYER_RADIUS, Math.max(PLAYER_RADIUS, target.x)),
    y: Math.min(HEIGHT - PLAYER_RADIUS, Math.max(PLAYER_RADIUS, target.y)),
  };
  return true;
}

export function throwSnowball(game, id, target, now) {
  const player = game.players.get(id);
  if (!player || !game.endsAt || now >= game.endsAt || !target || typeof target !== "object") return false;
  if (!Number.isFinite(target.x) || !Number.isFinite(target.y) ||
      target.x < 0 || target.x > WIDTH || target.y < 0 || target.y > HEIGHT ||
      now - player.lastShot < 500) return false;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return false;
  player.lastShot = now;
  game.snowballs.push({
    id: ++game.nextBall, owner: id, x: player.x, y: player.y,
    dx: dx / distance, dy: dy / distance, expiresAt: now + 2500,
  });
  return true;
}

export function tickGame(game, elapsedMs, now) {
  if (!game.endsAt || now >= game.endsAt) {
    game.snowballs = [];
    return;
  }
  const seconds = Math.max(0, Math.min(elapsedMs, 100)) / 1000;
  for (const player of game.players.values()) {
    if (player.destination) {
      const dx = player.destination.x - player.x;
      const dy = player.destination.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= PLAYER_SPEED * seconds) {
        player.x = player.destination.x;
        player.y = player.destination.y;
        player.destination = null;
        player.dx = 0;
        player.dy = 0;
        continue;
      }
      player.dx = dx / distance;
      player.dy = dy / distance;
    }
    player.x = Math.min(WIDTH - PLAYER_RADIUS, Math.max(PLAYER_RADIUS, player.x + player.dx * PLAYER_SPEED * seconds));
    player.y = Math.min(HEIGHT - PLAYER_RADIUS, Math.max(PLAYER_RADIUS, player.y + player.dy * PLAYER_SPEED * seconds));
  }
  game.snowballs = game.snowballs.filter((ball) => {
    ball.x += ball.dx * SNOWBALL_SPEED * seconds;
    ball.y += ball.dy * SNOWBALL_SPEED * seconds;
    if (now >= ball.expiresAt || ball.x < 0 || ball.x > WIDTH || ball.y < 0 || ball.y > HEIGHT) return false;
    for (const player of game.players.values()) {
      if (player.id !== ball.owner && now >= player.invulnerableUntil &&
          Math.hypot(player.x - ball.x, player.y - ball.y) <= PLAYER_RADIUS) {
        const owner = game.players.get(ball.owner);
        if (owner) owner.score++;
        Object.assign(player, spawn([...game.players.keys()].indexOf(player.id)), {
          destination: null, dx: 0, dy: 0, invulnerableUntil: now + 2000,
        });
        return false;
      }
    }
    return true;
  });
}

export function gameSnapshot(game) {
  const now = Date.now();
  return {
    players: [...game.players.values()].map(({ id, name, x, y, score, invulnerableUntil }) =>
      ({ id, name, x, y, score, shielded: now < invulnerableUntil })),
    snowballs: game.snowballs.map(({ id, x, y }) => ({ id, x, y })),
    startedAt: game.startedAt,
    endsAt: game.endsAt,
    active: Boolean(game.endsAt && now < game.endsAt),
    secondsRemaining: game.endsAt ? Math.max(0, Math.ceil((game.endsAt - now) / 1000)) : 0,
  };
}

export const SOLO_PLAYER_ID = "you";
const botNames = ["Frost", "Flurry", "Mittens", "Peppermint"];

export function createSoloGame() {
  const game = createGame();
  joinGame(game, SOLO_PLAYER_ID, "You");
  botNames.forEach((name, index) => joinGame(game, `bot-${index}`, name));
  return game;
}

export function updateSoloBots(game, now, random = Math.random) {
  if (game.startedAt === null || !game.endsAt || now >= game.endsAt) return;
  const target = game.players.get(SOLO_PLAYER_ID);
  if (!target) throw new Error("The local player is missing.");
  botNames.forEach((_, index) => {
    const id = `bot-${index}`;
    const bot = game.players.get(id);
    if (!bot) throw new Error("A snowball bot is missing.");
    const dx = target.x - bot.x;
    const dy = target.y - bot.y;
    const distance = Math.hypot(dx, dy);
    const direction = index % 2 === 0 ? 1 : -1;
    if (distance > 320) movePlayer(game, id, { x: dx, y: dy });
    else if (distance < 150) movePlayer(game, id, { x: -dx, y: -dy });
    else movePlayer(game, id, { x: -dy * direction, y: dx * direction });
    const cooldown = 1300 + index * 200;
    if (now - game.startedAt >= cooldown && now - bot.lastShot >= cooldown) {
      throwSnowball(game, id, {
        x: Math.max(0, Math.min(WIDTH, target.x + (random() - 0.5) * 100)),
        y: Math.max(0, Math.min(HEIGHT, target.y + (random() - 0.5) * 100)),
      }, now);
    }
  });
}
