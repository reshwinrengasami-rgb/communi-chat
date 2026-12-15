import { randomUUID } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { StreamChat } from "stream-chat";
import { connectToDatabase } from "@/lib/mongodb";
import DrawingPresence from "@/models/DrawingPresence";
import DrawingRoom from "@/models/DrawingRoom";
import { authorizeGroupMember, GroupAccessError } from "@/server/snowball-auth.mjs";
import {
  createRelay, expireRelay, joinRelay, leaveRelay, relayForUser, startRelay, submitRelay,
  type RelayGame, type StoredRelay,
} from "@/server/drawing-relay.mjs";

export const runtime = "nodejs";
const presenceTimeout = 45000;
const maxBodyBytes = 100000;
type Context = { params: Promise<{ channelId: string }> };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function duplicateKey(error: unknown) {
  return isRecord(error) && error.code === 11000;
}

function toStored(game: RelayGame): StoredRelay {
  return { ...game, players: [...game.players.values()], submitted: [...game.submitted] };
}

function fromStored(game: StoredRelay): RelayGame {
  return { ...game, players: new Map(game.players.map((player) => [player.id, player])), submitted: new Set(game.submitted) };
}

function respond(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function readBody(request: Request): Promise<unknown> {
  if (!request.body) throw new Error("Missing body");
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let length = 0;
  let text = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    length += chunk.value.byteLength;
    if (length > maxBodyBytes) {
      await reader.cancel();
      throw new Error("Request too large");
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

export async function POST(request: Request, context: Context) {
  let presenceId = "";
  let sessionId = "";
  let acquired = false;
  try {
    const { userId } = await auth();
    if (!userId) return respond({ error: "Please sign in." }, 401);
    const { channelId } = await context.params;
    if (!channelId || channelId.length > 128) return respond({ error: "Invalid group." }, 400);
    let body: unknown;
    try {
      body = await readBody(request);
    } catch {
      return respond({ error: "Invalid or oversized request." }, 400);
    }
    if (!isRecord(body) || typeof body.action !== "string" ||
        !["join", "poll", "start", "submit", "leave"].includes(body.action) ||
        typeof body.sessionId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.sessionId)) {
      return respond({ error: "Invalid game request." }, 400);
    }
    sessionId = body.sessionId;
    const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
    const secret = process.env.STREAM_API_SECRET;
    if (!apiKey || !secret) throw new Error("Stream credentials are not configured.");
    const identity = await authorizeGroupMember(StreamChat.getInstance(apiKey, secret), userId, channelId);
    await connectToDatabase();
    presenceId = JSON.stringify([channelId, userId]);
    const now = Date.now();
    const cutoff = new Date(now - presenceTimeout);
    if (body.action === "join") {
      try {
        await DrawingPresence.updateOne(
          { _id: presenceId, $or: [{ sessionId }, { lastSeen: { $lt: cutoff } }] },
          { $set: { channelId, userId, sessionId, lastSeen: new Date(now) } },
          { upsert: true },
        );
        acquired = true;
      } catch (error) {
        if (duplicateKey(error)) return respond({ error: "This account is already playing in another tab. Close it and try again." }, 409);
        throw error;
      }
    } else if (body.action === "leave") {
      const removed = await DrawingPresence.deleteOne({ _id: presenceId, sessionId });
      if (!removed.deletedCount) return respond({ state: null });
    } else {
      const heartbeat = await DrawingPresence.updateOne({ _id: presenceId, sessionId }, { $set: { lastSeen: new Date(now) } });
      if (!heartbeat.matchedCount) return respond({ error: "Your game session expired. Reconnecting…", code: "SESSION_EXPIRED" }, 409);
    }

    for (let attempt = 0; attempt < 12; attempt++) {
      let room = await DrawingRoom.findById(channelId).lean();
      if (!room) {
        if (body.action !== "join") return respond({ error: "The game ended. Reconnecting…", code: "SESSION_EXPIRED" }, 409);
        try {
          await DrawingRoom.create({
            _id: channelId, revision: 0, gameId: randomUUID(), game: toStored(createRelay()),
            notice: "", expiresAt: new Date(now + 2 * 60 * 60 * 1000),
          });
        } catch (error) {
          if (!duplicateKey(error)) throw error;
        }
        room = await DrawingRoom.findById(channelId).lean();
        if (!room) throw new Error("Could not create game room.");
      }

      let game = fromStored(room.game);
      const live = await DrawingPresence.find({ channelId, lastSeen: { $gte: cutoff } }, { userId: 1 }).lean();
      const liveIds = new Set(live.map((player) => player.userId));
      let changed = false;
      let notice = room.notice;
      let gameId = room.gameId;
      let revision = room.revision;
      for (const id of game.players.keys()) {
        if (!liveIds.has(id)) {
          if (leaveRelay(game, id)) notice = "A player left or disconnected. The game was canceled.";
          changed = true;
        }
      }
      if (game.players.size === 0 && body.action !== "join") {
        game = createRelay();
        gameId = randomUUID();
        notice = "";
        changed = true;
      }
      if (expireRelay(game, now)) changed = true;

      try {
        if (body.action === "join") {
          if (!game.players.has(userId)) {
            joinRelay(game, userId, identity.name);
            changed = true;
          }
        } else if (body.action !== "leave") {
          if (!game.players.has(userId)) return respond({ error: "Your game session expired. Reconnecting…", code: "SESSION_EXPIRED" }, 409);
          if (body.action === "start") {
            startRelay(game, now);
            gameId = randomUUID();
            notice = "";
            changed = true;
          } else if (body.action === "submit") {
            if (typeof body.gameId !== "string" || body.gameId !== gameId || typeof body.step !== "number") {
              throw new Error("This round has ended. Wait for the next round.");
            }
            submitRelay(game, userId, body.step, body.value, now);
            changed = true;
          }
        }
      } catch (error) {
        if (acquired) {
          await DrawingPresence.deleteOne({ _id: presenceId, sessionId });
          acquired = false;
        }
        return respond({ error: error instanceof Error ? error.message : "Could not update the game." }, 400);
      }

      if (changed) {
        const updated = await DrawingRoom.findOneAndUpdate(
          { _id: channelId, revision: room.revision },
          { $set: { game: toStored(game), gameId, notice, expiresAt: new Date(now + 2 * 60 * 60 * 1000) }, $inc: { revision: 1 } },
          { new: true },
        ).lean();
        if (!updated) continue;
        revision = updated.revision;
      }
      if (body.action === "poll" && body.knownRevision === revision && body.knownGameId === gameId) {
        return respond({
          unchanged: true, revision, gameId,
          secondsRemaining: game.deadline ? Math.max(0, Math.ceil((game.deadline - now) / 1000)) : 0,
        });
      }
      return respond({ state: body.action === "leave" ? null : { ...relayForUser(game, userId, now), gameId, notice, revision } });
    }
    if (acquired) {
      await DrawingPresence.deleteOne({ _id: presenceId, sessionId });
      acquired = false;
    }
    return respond({ error: "The game is busy. Please try again." }, 409);
  } catch (error) {
    if (acquired) {
      try {
        await DrawingPresence.deleteOne({ _id: presenceId, sessionId });
      } catch (cleanupError) {
        console.error("Could not remove drawing game presence", cleanupError);
      }
    }
    if (error instanceof GroupAccessError) return respond({ error: "Group membership required." }, 403);
    console.error("Drawing telephone request failed", error);
    return respond({ error: "Could not connect to Drawing Telephone. Please try again." }, 500);
  }
}
