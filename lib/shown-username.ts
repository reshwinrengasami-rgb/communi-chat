type UsernameProfile = {
  username?: string | null;
  unsafeMetadata?: unknown;
  /** The name Clerk's webhooks use for the same data. */
  unsafe_metadata?: unknown;
};

/**
 * The username with the capital letters its owner chose.
 * People can edit this data themselves, so it only counts when the letters are
 * the same as the real username. Nobody can use it to look like someone else.
 */
export function shownUsername(profile: UsernameProfile): string {
  const username = profile.username?.trim() ?? "";
  const metadata = profile.unsafeMetadata ?? profile.unsafe_metadata;
  const chosen = typeof metadata === "object" && metadata !== null && "shownUsername" in metadata
    ? metadata.shownUsername
    : undefined;
  return typeof chosen === "string" && chosen.toLowerCase() === username.toLowerCase() ? chosen : username;
}
