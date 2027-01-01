export function peopleSearchTerm(query: string): string | null {
  const search = query.trim();
  return search.length >= 2 && search.length <= 80 ? search : null;
}

export function peopleSearchPattern(search: string): RegExp {
  return new RegExp(`^${escapePattern(search)}`, "i");
}

/**
 * Only contacts match by partial username. Anyone else must be entered exactly,
 * so the full list of members cannot be browsed.
 */
export function peopleSearchFilter(userId: string, contactIds: string[], search: string | null) {
  const contacts = { $in: contactIds.filter((id) => id !== userId) };
  if (!search) return { clerkId: contacts };
  return {
    clerkId: { $ne: userId },
    $or: [
      { clerkId: contacts, username: peopleSearchPattern(search) },
      { username: new RegExp(`^${escapePattern(search)}$`, "i") },
      { email: search.toLowerCase() },
    ],
  };
}

function escapePattern(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
