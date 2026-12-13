import { auth } from "@clerk/nextjs/server";
import { pipeline, type TextGenerationPipeline } from "@huggingface/transformers";
import { connectToDatabase } from "@/lib/mongodb";
import { isSavedSantaHistory, type SantaMessage } from "@/lib/santa-chat";
import SantaConversation from "@/models/SantaConversation";

export const runtime = "nodejs";

let model: Promise<TextGenerationPipeline> | undefined;
let busy = false;

function getModel() {
  if (!model) {
    model = pipeline("text-generation", "onnx-community/Qwen2.5-0.5B-Instruct", {
      dtype: "q4",
    }).catch((error: unknown) => {
      model = undefined;
      throw error;
    });
  }
  return model;
}

export async function GET() {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  try {
    await connectToDatabase();
    const conversation = await SantaConversation.findOne({ userId }).lean();
    const messages: unknown = conversation ? conversation.messages : [];
    if (!isSavedSantaHistory(messages)) throw new Error("Invalid saved Santa conversation.");
    void getModel().catch((error: unknown) => {
      console.error("Could not prepare Santa model", error);
    });
    return Response.json({ messages });
  } catch (error) {
    console.error("Could not load Santa conversation", error);
    return Response.json({ error: "Could not load your saved conversation." }, { status: 500 });
  }
}

export async function DELETE() {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });
  try {
    await connectToDatabase();
    await SantaConversation.deleteOne({ userId });
    return Response.json({ cleared: true });
  } catch (error) {
    console.error("Could not clear Santa conversation", error);
    return Response.json({ error: "Could not clear your saved conversation." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return Response.json({ error: "Please sign in first." }, { status: 401 });

  let value: unknown;
  try {
    const body = await request.text();
    if (body.length > 2000) return Response.json({ error: "Message is too large." }, { status: 413 });
    value = JSON.parse(body);
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!value || typeof value !== "object" || !("message" in value) ||
      typeof value.message !== "string" || !value.message.trim() || value.message.length > 500) {
    return Response.json({ error: "Enter a message of up to 500 characters." }, { status: 400 });
  }
  if (busy) return Response.json({ error: "Santa is busy. Please try again in a moment." }, { status: 503 });

  busy = true;
  try {
    await connectToDatabase();
    const conversation = await SantaConversation.findOneAndUpdate(
      { userId },
      { $setOnInsert: { userId, messages: [], revision: 0 } },
      { upsert: true, new: true },
    ).lean();
    if (!conversation || !isSavedSantaHistory(conversation.messages)) {
      throw new Error("Invalid saved Santa conversation.");
    }
    const message: SantaMessage = { role: "user", content: value.message.trim() };
    const history = [...conversation.messages, message].slice(-8).map((item) => ({
      role: item.role,
      content: item.content.slice(0, 500),
    }));
    const generator = await getModel();
    const result = await generator([
      { role: "system", content: "You are Santa Claus at the North Pole, talking directly to a friend. Always speak in the first person as Santa. Be warm and playful. Answer the question directly in one or two short sentences. Never mention being an AI, model or assistant. Never ask for private information." },
      ...history,
    ], { max_new_tokens: 64, do_sample: false, repetition_penalty: 1.1 });
    const generated = result[0]?.generated_text;
    const reply = generated?.[generated.length - 1];
    if (!reply || reply.role !== "assistant" || typeof reply.content !== "string" || !reply.content.trim()) {
      throw new Error("The model returned an empty response.");
    }
    const responseMessage: SantaMessage = { role: "assistant", content: reply.content.trim().slice(0, 2000) };
    const updated = await SantaConversation.findOneAndUpdate(
      { _id: conversation._id, userId, revision: conversation.revision },
      { $push: { messages: { $each: [message, responseMessage], $slice: -100 } }, $inc: { revision: 1 } },
      { new: true },
    ).lean();
    if (!updated) {
      return Response.json({ error: "Your conversation changed elsewhere. Reload it and try again." }, { status: 409 });
    }
    if (!isSavedSantaHistory(updated.messages)) throw new Error("Invalid saved Santa conversation.");
    return Response.json({ messages: updated.messages });
  } catch (error) {
    console.error("Santa conversation failed", error);
    return Response.json({ error: "Santa couldn't reply or save your conversation. Please try again." }, { status: 500 });
  } finally {
    busy = false;
  }
}
