export type RelayPlayer = { id: string; name: string };
export type RelayStep = { author: string; kind: "text" | "drawing"; value: string };
export type RelayChain = { owner: string; steps: RelayStep[] };
export type RelayGame = {
  players: Map<string, RelayPlayer>;
  phase: "lobby" | "playing" | "reveal";
  order: string[];
  chains: RelayChain[];
  step: number;
  submitted: Set<string>;
  deadline: number | null;
};
export type StoredRelay = Omit<RelayGame, "players" | "submitted"> & {
  players: RelayPlayer[];
  submitted: string[];
};
export type RelayView = ReturnType<typeof relayForUser>;
export function createRelay(): RelayGame;
export function joinRelay(game: RelayGame, id: string, name: string): void;
export function startRelay(game: RelayGame, now: number): void;
export function submitRelay(game: RelayGame, userId: string, step: number, value: unknown, now: number): void;
export function expireRelay(game: RelayGame, now: number): boolean;
export function leaveRelay(game: RelayGame, id: string): boolean;
export function relayForUser(game: RelayGame, userId: string, now: number): {
  phase: RelayGame["phase"];
  players: RelayPlayer[];
  step: number;
  totalSteps: number;
  submitted: boolean;
  submittedCount: number;
  task: "text" | "drawing" | null;
  previous: RelayStep | null;
  secondsRemaining: number;
  chains: RelayChain[];
};
