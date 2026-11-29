export type SupportChatRole = "user" | "assistant";
export type SupportChatMessage = { role: SupportChatRole; content: string };

export function cleanSupportText(value: unknown, maxLength?: number): string;
export function sanitizeSupportHistory(entries: unknown): SupportChatMessage[];
