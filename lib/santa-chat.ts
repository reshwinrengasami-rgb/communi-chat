export type SantaMessage = {
  role: "user" | "assistant";
  content: string;
};

export function isSavedSantaHistory(value: unknown): value is SantaMessage[] {
  return Array.isArray(value) && value.length <= 100 && value.every((message) =>
    message !== null &&
    typeof message === "object" &&
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" &&
    message.content.trim().length > 0 &&
    message.content.length <= 2000
  );
}

