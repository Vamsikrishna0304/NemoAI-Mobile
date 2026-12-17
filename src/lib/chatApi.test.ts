import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ChatApiError, sendChatMessage } from "./chat.ts";
import { resolveMobileApiBaseUrl } from "./apiBaseUrl.ts";

function message(role: "user" | "assistant", id: string, clientMessageId: string | null) {
  return {
    id,
    conversationId: "conversation-1",
    role,
    content: role === "user" ? "How much did I spend?" : "I need your saved records to answer.",
    clientMessageId,
    createdAt: "2026-12-16T10:00:00.000Z",
  };
}

describe("Nemo chat API client", () => {
  it("resolves Android Expo Go development traffic to the Expo LAN host", () => {
    assert.equal(
      resolveMobileApiBaseUrl(undefined, "192.168.1.25:8081", true),
      "http://192.168.1.25:4000",
    );
    assert.equal(
      resolveMobileApiBaseUrl("http://localhost:4000", "192.168.1.25:8081", true),
      "http://192.168.1.25:4000",
    );
  });

  it("sends an authenticated message without allowing client-supplied financial context", async () => {
    const previousUrl = process.env.EXPO_PUBLIC_API_URL;
    const previousFetch = globalThis.fetch;
    const previousInfo = console.info;
    const diagnosticLogs: string[] = [];
    console.info = (...args) => diagnosticLogs.push(JSON.stringify(args));
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:4000/";
    const captured: {
      url?: string;
      headers?: Headers;
      body?: Record<string, unknown>;
    } = {};
    globalThis.fetch = async (input, init) => {
      captured.url = String(input);
      captured.headers = new Headers(init?.headers);
      captured.body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return new Response(JSON.stringify({
        conversationId: "conversation-1",
        userMessage: message("user", "message-1", "client-message-123"),
        assistantMessage: message("assistant", "message-2", null),
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };

    try {
      const result = await sendChatMessage("private-access-token", {
        conversationId: null,
        clientMessageId: "client-message-123",
        message: "How much did I spend?",
      });
      assert.equal(captured.url, "http://localhost:4000/api/chat/messages");
      assert.equal(captured.headers?.get("Authorization"), "Bearer private-access-token");
      assert.deepEqual(captured.body, {
        clientMessageId: "client-message-123",
        message: "How much did I spend?",
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      });
      assert.equal(result.assistantMessage.role, "assistant");
      const diagnostics = diagnosticLogs.join("\n");
      assert.match(diagnostics, /http:\/\/localhost:4000\/api\/chat\/messages/);
      assert.match(diagnostics, /"method":"POST"/);
      assert.match(diagnostics, /"authorizationHeaderPresent":true/);
      assert.match(diagnostics, /"bodyFields":\["clientMessageId","message","timeZone"\]/);
      assert.doesNotMatch(diagnostics, /private-access-token|How much did I spend\?/);
    } finally {
      globalThis.fetch = previousFetch;
      console.info = previousInfo;
      if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
      else process.env.EXPO_PUBLIC_API_URL = previousUrl;
    }
  });

  it("preserves retry identifiers when the backend reports a saved user message", async () => {
    const previousUrl = process.env.EXPO_PUBLIC_API_URL;
    const previousFetch = globalThis.fetch;
    const previousInfo = console.info;
    const diagnosticLogs: string[] = [];
    console.info = (...args) => diagnosticLogs.push(JSON.stringify(args));
    process.env.EXPO_PUBLIC_API_URL = "http://localhost:4000";
    globalThis.fetch = async () => new Response(JSON.stringify({
      error: "Nemo couldn't prepare a reply right now.",
      conversationId: "conversation-1",
      userMessage: message("user", "message-1", "client-message-123"),
    }), { status: 502, headers: { "Content-Type": "application/json" } });

    try {
      await assert.rejects(
        sendChatMessage("token", {
          conversationId: null,
          clientMessageId: "client-message-123",
          message: "How much did I spend?",
        }),
        (error: unknown) =>
          error instanceof ChatApiError &&
          error.conversationId === "conversation-1" &&
          error.userMessage?.clientMessageId === "client-message-123",
      );
      assert.match(diagnosticLogs.join("\n"), /"status":502/);
    } finally {
      globalThis.fetch = previousFetch;
      console.info = previousInfo;
      if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
      else process.env.EXPO_PUBLIC_API_URL = previousUrl;
    }
  });
});
