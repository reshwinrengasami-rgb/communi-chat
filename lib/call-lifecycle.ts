type Session = {
  ended_at?: string;
  accepted_by: Record<string, string>;
  rejected_by: Record<string, string>;
  participants: Array<{ user: { id: string } }>;
};

type LifecycleCall = {
  isCreatedByMe: unknown;
  state: {
    endedAt?: Date;
    createdBy?: { id: string };
    session?: Session;
    remoteParticipants: unknown[];
  };
};

type LeavableCall = LifecycleCall & {
  endCall: () => Promise<unknown>;
  leave: () => Promise<unknown>;
};

/** True when a call was ended, or cancelled by the person who started it. */
export function isCallOver(call: LifecycleCall): boolean {
  const { endedAt, session, createdBy } = call.state;
  return Boolean(endedAt || session?.ended_at || (createdBy && session?.rejected_by[createdBy.id]));
}

/** Finds a live call from someone else that this user has not declined. */
export function recoverableCall<T extends LifecycleCall>(
  calls: T[],
  userId: string,
): { call: T; alreadyAnswered: boolean } | null {
  const call = calls.find((candidate) => {
    const session = candidate.state.session;
    return !candidate.isCreatedByMe && !isCallOver(candidate) &&
      !session?.rejected_by[userId] &&
      session?.participants.some(({ user }) => user.id !== userId);
  });
  return call ? { call, alreadyAnswered: Boolean(call.state.session?.accepted_by[userId]) } : null;
}

/**
 * Leaves a call. When the caller leaves and nobody else is there, the call is
 * ended so that it stops ringing on the other person's devices.
 */
export async function hangUp(call: LeavableCall): Promise<void> {
  if (call.isCreatedByMe && call.state.remoteParticipants.length === 0) {
    try {
      await call.endCall();
    } catch (error) {
      console.error("Unable to end the call for everyone", error);
    }
  }
  try {
    await call.leave();
  } catch (error) {
    // Ending a call can already have made this device leave it.
    console.warn("The call was already left", error);
  }
}
