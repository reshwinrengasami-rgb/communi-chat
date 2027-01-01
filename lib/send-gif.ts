type GifMessage = {
  id: string;
  type?: string;
  attachments?: Array<{ actions?: Array<{ name?: string; value?: string }> }>;
};

type GifChannel = {
  sendMessage: (message: { text: string }) => Promise<{ message: GifMessage }>;
  sendAction: (messageId: string, formData: Record<string, string>) => Promise<unknown>;
};

/**
 * Giphy first answers with a preview that only the sender can see. Confirming
 * the preview's "send" action is what posts the GIF to the chat.
 * Returns false when no GIF was found.
 */
export async function sendGif(channel: GifChannel, query: string): Promise<boolean> {
  const { message } = await channel.sendMessage({ text: `/giphy ${query.trim()}`.trim() });
  if (message.type !== "ephemeral") return message.type !== "error";
  const action = message.attachments
    ?.flatMap((attachment) => attachment.actions ?? [])
    .find(({ name, value }) => name && value === "send");
  if (!action?.name) return false;
  await channel.sendAction(message.id, { [action.name]: "send" });
  return true;
}
