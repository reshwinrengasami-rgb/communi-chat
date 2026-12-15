export class GroupAccessError extends Error {}

export async function authorizeGroupMember(stream, userId, channelId) {
    const channels = await stream.queryChannels(
      { cid: { $eq: `messaging:${channelId}` }, members: { $in: [userId] } },
      {},
      { state: false, watch: false, limit: 1 },
    );
    const channel = channels[0];
    if (!channel || channel.cid !== `messaging:${channelId}`) throw new GroupAccessError("Group membership required.");
    const isGroup = channel.data?.is_group || channel.data?.name || (channel.data?.member_count ?? 0) > 2;
    if (!isGroup) throw new GroupAccessError("Group membership required.");
    const members = await channel.queryMembers({ user_id: userId }, [], { limit: 1 });
    const member = members.members.find((item) => item.user_id === userId);
    if (!member) throw new GroupAccessError("Group membership required.");
    return { id: userId, name: member.user?.username || "Player" };
}

