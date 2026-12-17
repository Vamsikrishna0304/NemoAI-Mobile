import type { ChatMessage } from "./chat";
import type { NemoExpression } from "../components/NemoMascot";

export function getNemoExpression(
  processing: boolean,
  messages: readonly ChatMessage[],
  hasError: boolean,
): NemoExpression {
  if (processing) return "thinking";
  if (hasError) return "concerned";
  const lastAssistant = [...messages].reverse().find((message) => message.role === "assistant");
  if (!lastAssistant) return "happy";
  if (/\b(overspend|overspending|debt|cut back|reduce expenses)\b/i.test(lastAssistant.content)) {
    return "concerned";
  }
  if (/\b(goal|saving|savings|progress|milestone)\b/i.test(lastAssistant.content)) {
    return "encouraging";
  }
  return "neutral";
}

export function formatChatTimestamp(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  }).format(date);
}

export const suggestedQuestions = [
  "How much did I spend this month?",
  "What is my biggest expense category?",
  "How are my savings goals progressing?",
  "Where might I reduce expenses?",
  "Can I save ₹5,000 monthly?",
] as const;
