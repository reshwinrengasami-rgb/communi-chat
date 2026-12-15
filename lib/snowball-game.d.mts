export type SnowballPlayer = {
  id: string;
  name: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  destination: { x: number; y: number } | null;
  score: number;
  lastShot: number;
  invulnerableUntil: number;
};
export type Snowball = { id: number; owner: string; x: number; y: number; dx: number; dy: number; expiresAt: number };
export type SnowballGameState = {
  players: Map<string, SnowballPlayer>;
  snowballs: Snowball[];
  startedAt: number | null;
  endsAt: number | null;
  nextBall: number;
};
export type SnowballSnapshot = {
  players: Array<Pick<SnowballPlayer, "id" | "name" | "x" | "y" | "score"> & { shielded: boolean }>;
  snowballs: Array<Pick<Snowball, "id" | "x" | "y">>;
  startedAt: number | null;
  endsAt: number | null;
  active: boolean;
  secondsRemaining: number;
};
export const SOLO_PLAYER_ID: string;
export function createSoloGame(): SnowballGameState;
export function startGame(game: SnowballGameState, now: number): void;
export function movePlayer(game: SnowballGameState, id: string, input: { x: number; y: number }): void;
export function movePlayerTo(game: SnowballGameState, id: string, target: { x: number; y: number }, now: number): boolean;
export function throwSnowball(game: SnowballGameState, id: string, target: { x: number; y: number }, now: number): boolean;
export function updateSoloBots(game: SnowballGameState, now: number, random?: () => number): void;
export function tickGame(game: SnowballGameState, elapsedMs: number, now: number): void;
export function gameSnapshot(game: SnowballGameState): SnowballSnapshot;
