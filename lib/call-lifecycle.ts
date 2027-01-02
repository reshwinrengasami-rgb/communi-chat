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
  state: { members: unknown[] };
  endCall: () => Promise<unknown>;
  reject: (reason: "cancel") => Promise<unknown>;
  sendCustomEvent: (payload: { type: string }) => Promise<unknown>;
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

/** Tells the other person in a one-to-one call that this person hung up. */
export const hungUpEvent = "communichat.hung-up";

const maximumSignalMs = 3000;

async function tellOthers(call: LeavableCall): Promise<void> {
  const { members, remoteParticipants } = call.state;
  const unanswered = Boolean(call.isCreatedByMe) && remoteParticipants.length === 0;
  const direct = members.length > 0 && members.length <= 2 && remoteParticipants.length <= 1;
  if (!unanswered && !direct) return;
  try {
    await call.endCall();
  } catch (error) {
    // Ending can be refused, depending on the permissions set in Stream.
    console.warn("Unable to end the call for everyone, telling them instead", error);
    if (unanswered) await call.reject("cancel");
    else await call.sendCustomEvent({ type: hungUpEvent });
  }
}

/**
 * Leaves a call. A one-to-one call ends for both people. A group call goes on
 * without this person, unless they started it and nobody has answered yet.
 */
export async function hangUp(call: LeavableCall): Promise<void> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    // With a bad connection, still stop the camera and microphone soon.
    await Promise.race([
      tellOthers(call),
      new Promise<void>((resolve) => { timeout = setTimeout(resolve, maximumSignalMs); }),
    ]);
  } catch (error) {
    console.error("Unable to tell the others that the call is over", error);
  } finally {
    clearTimeout(timeout);
  }
  try {
    await call.leave();
  } catch (error) {
    // Ending a call can already have made this device leave it.
    console.warn("The call was already left", error);
  }
}
