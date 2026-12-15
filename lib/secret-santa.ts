export type Wish = { text: string; image: string };
export type SantaParticipant = { userId: string; firstName: string; lastName: string; wishes: Wish[] };
export type SantaAssignment = { giverId: string; recipientId: string };
export type SantaExchange = {
  organizerId: string;
  participants: SantaParticipant[];
  assignments: SantaAssignment[];
  announced: boolean;
  revision: number;
};

export function createAssignments(ids: string[], randomIndex: (max: number) => number): SantaAssignment[] {
  if (ids.length < 2 || new Set(ids).size !== ids.length) {
    throw new Error("At least two different people are required.");
  }
  const shuffled = [...ids];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const index = randomIndex(i);
    if (!Number.isInteger(index) || index < 0 || index >= i) throw new Error("Invalid random index.");
    [shuffled[i], shuffled[index]] = [shuffled[index], shuffled[i]];
  }
  return ids.map((giverId, index) => ({ giverId, recipientId: shuffled[index] }));
}

export function exchangeForUser(exchange: SantaExchange, userId: string) {
  const own = exchange.participants.find((participant) => participant.userId === userId) ?? null;
  const assignment = exchange.assignments.find((item) => item.giverId === userId);
  const recipient = assignment
    ? exchange.participants.find((participant) => participant.userId === assignment.recipientId)
    : undefined;
  if (assignment && !recipient) throw new Error("The recipient could not be found.");
  return {
    organizer: exchange.organizerId === userId,
    count: exchange.participants.length,
    drawn: exchange.assignments.length > 0,
    announced: exchange.announced,
    participants: exchange.organizerId === userId && exchange.assignments.length === 0
      ? exchange.participants.map(({ userId: id, firstName, lastName }) => ({ id, firstName, lastName }))
      : [],
    own: own ? { firstName: own.firstName, lastName: own.lastName, wishes: own.wishes } : null,
    recipient: recipient ? { firstName: recipient.firstName, lastName: recipient.lastName, wishes: recipient.wishes } : null,
    announcedNames: exchange.announced
      ? exchange.participants.map(({ firstName, lastName }) => `${firstName} ${lastName}`)
      : [],
  };
}

export type SantaView = ReturnType<typeof exchangeForUser>;

export function isSantaView(value: unknown): value is SantaView {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  const isPerson = (person: unknown) => {
    if (!person || typeof person !== "object" || Array.isArray(person)) return false;
    const data = person as Record<string, unknown>;
    return typeof data.firstName === "string" && typeof data.lastName === "string" &&
      Array.isArray(data.wishes) && data.wishes.length === 5 && data.wishes.every((wish: unknown) => {
        if (!wish || typeof wish !== "object" || Array.isArray(wish)) return false;
        const item = wish as Record<string, unknown>;
        return typeof item.text === "string" && typeof item.image === "string";
      });
  };
  return typeof record.organizer === "boolean" && typeof record.count === "number" &&
    typeof record.drawn === "boolean" && typeof record.announced === "boolean" &&
    (record.own === null || isPerson(record.own)) && (record.recipient === null || isPerson(record.recipient)) &&
    Array.isArray(record.announcedNames) && record.announcedNames.every((name: unknown) => typeof name === "string") &&
    Array.isArray(record.participants) && record.participants.every((person: unknown) => {
      if (!person || typeof person !== "object" || Array.isArray(person)) return false;
      const data = person as Record<string, unknown>;
      return typeof data.id === "string" && typeof data.firstName === "string" && typeof data.lastName === "string";
    });
}
