import type { StreamChat } from "stream-chat";

export class GroupAccessError extends Error {}
export function authorizeGroupMember(
  stream: StreamChat,
  userId: string,
  channelId: string,
): Promise<{ id: string; name: string }>;
