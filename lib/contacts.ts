import { StreamChat } from "stream-chat";

const pageSize = 30;
const maximumPages = 10;

/** The people a user already shares a conversation with. */
export async function getContactIds(userId: string): Promise<string[]> {
  const apiKey = process.env.NEXT_PUBLIC_STREAM_API_KEY;
  const apiSecret = process.env.STREAM_API_SECRET;
  if (!apiKey || !apiSecret) throw new Error("Stream credentials are not configured");

  const streamServer = StreamChat.getInstance(apiKey, apiSecret);
  const contacts = new Set<string>();
  for (let page = 0; page < maximumPages; page += 1) {
    const channels = await streamServer.queryChannels(
      { type: "messaging", members: { $in: [userId] } },
      { last_message_at: -1 },
      { limit: pageSize, offset: page * pageSize, state: true, watch: false, message_limit: 0 },
    );
    for (const channel of channels) {
      for (const memberId of Object.keys(channel.state.members)) contacts.add(memberId);
    }
    if (channels.length < pageSize) break;
  }
  contacts.delete(userId);
  return [...contacts];
}
