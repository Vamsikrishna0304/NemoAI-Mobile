import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ChatMessage } from "./chat.ts";
import { formatChatTimestamp, getNemoExpression } from "./chatPresentation.ts";

function assistantMessage(content: string): ChatMessage {
  return {
    id: "assistant-1",
    conversationId: "conversation-1",
    role: "assistant",
    content,
    clientMessageId: null,
    createdAt: "2026-12-16T10:00:00.000Z",
  };
}

describe("Nemo chat presentation", () => {
  it("chooses expressions for greeting, processing, goals, concern, and errors", () => {
    assert.equal(getNemoExpression(false, [], false), "happy");
    assert.equal(getNemoExpression(true, [], false), "thinking");
    assert.equal(getNemoExpression(false, [assistantMessage("Your goal is progressing.")], false), "encouraging");
    assert.equal(getNemoExpression(false, [assistantMessage("Let's review overspending.")], false), "concerned");
    assert.equal(getNemoExpression(false, [], true), "concerned");
  });

  it("formats valid conversation timestamps and safely omits invalid ones", () => {
    assert.match(formatChatTimestamp("2026-12-16T10:00:00.000Z"), /\d/);
    assert.equal(formatChatTimestamp("not-a-date"), "");
  });
});
