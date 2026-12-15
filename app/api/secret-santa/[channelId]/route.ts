import { randomInt } from "node:crypto";
import { auth } from "@clerk/nextjs/server";
import { StreamChat } from "stream-chat";
import { connectToDatabase } from "@/lib/mongodb";
import { createAssignments, exchangeForUser, type SantaParticipant, type Wish } from "@/lib/secret-santa";
import SecretSanta from "@/models/SecretSanta";
import { authorizeGroupMember, GroupAccessError } from "@/server/snowball-auth.mjs";

export const runtime = "nodejs";
const maxBodyBytes = 500_000;
const maxImageBytes = 64 * 1024;
type Context = { params: Promise<{ channelId: string }> };

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateImage(value: unknown): value is string {
  if (value === "") return true;
  if (typeof value !== "string" || value.length > Math.ceil(maxImageBytes / 3) * 4 + 30) return false;
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return false;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > maxImageBytes || bytes.toString("base64") !== match[2]) return false;
  if (match[1] === "png") return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (match[1] === "jpeg") return bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  return bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
}

function parseParticipant(value: unknown, userId: string): SantaParticipant | null {
  if (!isRecord(value) || typeof value.firstName !== "string" || typeof value.lastName !== "string" ||
      !Array.isArray(value.wishes) || value.wishes.length !== 5) return null;
  const firstName = value.firstName.trim();
  const lastName = value.lastName.trim();
  if (!firstName || firstName.length > 80 || !lastName || lastName.length > 80) return null;
  const wishes: Wish[] = [];
  for (const wish of value.wishes) {
    if (!isRecord(wish) || typeof wish.text !== "string" || !wish.text.trim() ||
        wish.text.trim().length > 150 || !validateImage(wish.image)) return null;
    wishes.push({ text: wish.text.trim(), image: wish.image });
  }
  return { userId, firstName, lastName, wishes };
}

async function readBody(request: Request): Promise<unknown> {
  if (!request.body) throw new Error("Missing request body.");
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > maxBodyBytes) {
      await reader.cancel();
      throw new Error("Request too large.");
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

async function authorize(context: Context) {
  const { userId } = await auth();
  if (!userId) return { error: Response.json({ error: "Please sign in." }, { status: 401 }) };
  const { channelId } = await context.params;
  if (!channelId || channelId.length > 128) return { error: Response.json({ error: "Invalid group." }, { status: 400 }) };
  const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
  const secret = process.env.STREAM_API_SECRET;
  if (!apiKey || !secret) throw new Error("Stream credentials are not configured.");
  const stream = StreamChat.getInstance(apiKey, secret);
  await authorizeGroupMember(stream, userId, channelId);
  return { userId, channelId, stream };
}

function handleError(error: unknown) {
  if (error instanceof GroupAccessError) return Response.json({ error: "Group membership required." }, { status: 403 });
  console.error("Secret Santa request failed", error);
  return Response.json({ error: "Could not update Secret Santa. Please try again." }, { status: 500 });
}

export async function GET(_request: Request, context: Context) {
  try {
    const result = await authorize(context);
    if (result.error) return result.error;
    await connectToDatabase();
    const exchange = await SecretSanta.findById(result.channelId).lean();
    return Response.json({ exchange: exchange ? exchangeForUser(exchange, result.userId) : null }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    const result = await authorize(context);
    if (result.error) return result.error;
    let body: unknown;
    try {
      body = await readBody(request);
    } catch {
      return Response.json({ error: "Invalid or oversized request." }, { status: 400 });
    }
    if (!isRecord(body) || typeof body.action !== "string") {
      return Response.json({ error: "Invalid action." }, { status: 400 });
    }
    await connectToDatabase();
    if (body.action === "create") {
      try {
        await SecretSanta.create({ _id: result.channelId, organizerId: result.userId });
      } catch (error) {
        if (isRecord(error) && error.code === 11000) return Response.json({ error: "An exchange already exists." }, { status: 409 });
        throw error;
      }
    } else {
      const current = await SecretSanta.findById(result.channelId).lean();
      if (!current) return Response.json({ error: "Start an exchange first." }, { status: 404 });
      let updates: Record<string, unknown>;
      if (body.action === "join") {
        if (current.assignments.length) return Response.json({ error: "The draw has already happened." }, { status: 409 });
        const participant = parseParticipant(body.participant, result.userId);
        if (!participant) return Response.json({ error: "Enter a first and last name and five wishes. Images must be PNG, JPEG or WebP under 64 KB each." }, { status: 400 });
        const others = current.participants.filter((item) => item.userId !== result.userId);
        if (others.length >= 20) return Response.json({ error: "This exchange is limited to 20 participants." }, { status: 400 });
        updates = { participants: [...others, participant] };
      } else if (body.action === "leave" || body.action === "remove") {
        if (current.assignments.length) return Response.json({ error: "The draw has already happened." }, { status: 409 });
        if (body.action === "remove" && current.organizerId !== result.userId) {
          return Response.json({ error: "Only the organizer can remove a participant." }, { status: 403 });
        }
        const target = body.action === "leave" ? result.userId : body.userId;
        if (typeof target !== "string" || !current.participants.some((participant) => participant.userId === target)) {
          return Response.json({ error: "Participant not found." }, { status: 404 });
        }
        updates = { participants: current.participants.filter((participant) => participant.userId !== target) };
      } else if (body.action === "draw") {
        if (current.organizerId !== result.userId) return Response.json({ error: "Only the organizer can draw names." }, { status: 403 });
        if (current.assignments.length) return Response.json({ error: "Names have already been drawn." }, { status: 409 });
        if (current.participants.length < 2) return Response.json({ error: "At least two people must join." }, { status: 400 });
        const ids = current.participants.map((participant) => participant.userId);
        const members = await result.stream.channel("messaging", result.channelId)
          .queryMembers({ user_id: { $in: ids } }, [], { limit: 20 });
        const memberIds = new Set(members.members.map((member) => member.user_id));
        if (ids.some((id) => !memberIds.has(id))) {
          return Response.json({ error: "A participant is no longer in the group. Remove them before drawing." }, { status: 409 });
        }
        updates = { assignments: createAssignments(ids, randomInt) };
      } else if (body.action === "announce") {
        if (current.organizerId !== result.userId) return Response.json({ error: "Only the organizer can announce recipients." }, { status: 403 });
        if (!current.assignments.length) return Response.json({ error: "Draw names first." }, { status: 400 });
        updates = { announced: true };
      } else {
        return Response.json({ error: "Invalid action." }, { status: 400 });
      }
      const updated = await SecretSanta.findOneAndUpdate(
        { _id: result.channelId, revision: current.revision },
        { $set: updates, $inc: { revision: 1 } },
        { new: true, runValidators: true },
      ).lean();
      if (!updated) return Response.json({ error: "The exchange changed. Reload and try again." }, { status: 409 });
      return Response.json({ exchange: exchangeForUser(updated, result.userId) });
    }
    const created = await SecretSanta.findById(result.channelId).lean();
    if (!created) throw new Error("Created exchange was not found.");
    return Response.json({ exchange: exchangeForUser(created, result.userId) });
  } catch (error) {
    return handleError(error);
  }
}
