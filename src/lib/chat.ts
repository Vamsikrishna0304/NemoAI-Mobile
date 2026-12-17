import { getMobileApiBaseUrl } from "./apiBaseUrl.ts";

export type ChatRole = "user" | "assistant";

export type ChatMessage = {
  id: string;
  conversationId: string;
  role: ChatRole;
  content: string;
  clientMessageId: string | null;
  createdAt: string;
  pending?: boolean;
  failed?: boolean;
};

export type ChatConversation = {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
};

export class ChatApiError extends Error {
  readonly status: number | null;
  readonly conversationId?: string;
  readonly userMessage?: ChatMessage;

  constructor(
    message: string,
    status: number | null,
    conversationId?: string,
    userMessage?: ChatMessage,
  ) {
    super(message);
    this.name = "ChatApiError";
    this.status = status;
    this.conversationId = conversationId;
    this.userMessage = userMessage;
  }
}

function apiUrl() {
  const isDevelopment = process.env.NODE_ENV === "development";
  try {
    return getMobileApiBaseUrl(process.env.EXPO_PUBLIC_API_URL, isDevelopment);
  } catch (error) {
    throw new ChatApiError(
      error instanceof Error ? error.message : "The chat API URL is not configured.",
      null,
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isConversation(value: unknown): value is ChatConversation {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.title === "string" &&
    typeof value.createdAt === "string" &&
    typeof value.updatedAt === "string";
}

function isMessage(value: unknown): value is ChatMessage {
  return isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.conversationId === "string" &&
    (value.role === "user" || value.role === "assistant") &&
    typeof value.content === "string" &&
    (value.clientMessageId === null || typeof value.clientMessageId === "string") &&
    typeof value.createdAt === "string";
}

function diagnosticUrl(value: string) {
  try {
    const url = new URL(value);
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return url.toString();
  } catch {
    return "[invalid-url]";
  }
}

function requestBodyFields(body: BodyInit | null | undefined) {
  if (typeof body !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(body);
    if (!isRecord(parsed)) return [];
    return ["conversationId", "clientMessageId", "message", "timeZone"]
      .filter((field) => field in parsed);
  } catch {
    return [];
  }
}

async function request<T>(
  path: string,
  accessToken: string,
  init?: RequestInit,
): Promise<T> {
  const url = `${apiUrl()}/api/chat${path}`;
  const method = init?.method ?? "GET";
  const authorizationHeaderPresent = Boolean(accessToken);
  console.info("[nemo-chat] request", {
    url: diagnosticUrl(url),
    method,
    authorizationHeaderPresent,
    bodyFields: requestBodyFields(init?.body),
  });
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90_000);
  try {
    response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
    console.info("[nemo-chat] response", {
      url: diagnosticUrl(url),
      method,
      status: response.status,
    });
  } catch (error) {
    console.warn("[nemo-chat] request failed before an HTTP response", {
      url: diagnosticUrl(url),
      method,
      authorizationHeaderPresent,
      responseReceived: false,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    throw new ChatApiError(
      controller.signal.aborted
        ? "Nemo took too long to reply. Retry when you're ready."
        : "Nemo couldn't reach the chat service. Check your connection and retry.",
      null,
    );
  } finally {
    clearTimeout(timeout);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ChatApiError("The chat service returned an unreadable response. Please retry.", response.status);
  }
  if (!response.ok) {
    const body = isRecord(payload) ? payload : {};
    const userMessage = isMessage(body.userMessage) ? body.userMessage : undefined;
    throw new ChatApiError(
      typeof body.error === "string" ? body.error : "Nemo couldn't complete that request. Please retry.",
      response.status,
      typeof body.conversationId === "string" ? body.conversationId : undefined,
      userMessage,
    );
  }
  return payload as T;
}

export function createClientMessageId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function currentTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export async function listChatConversations(accessToken: string) {
  const response = await request<{ conversations: unknown }>("/conversations", accessToken);
  if (!Array.isArray(response.conversations) || !response.conversations.every(isConversation)) {
    throw new ChatApiError("Nemo couldn't read your chat history. Please retry.", null);
  }
  return response.conversations;
}

export async function loadChatConversation(accessToken: string, id: string) {
  const response = await request<{ conversation: unknown; messages: unknown }>(
    `/conversations/${encodeURIComponent(id)}`,
    accessToken,
  );
  if (
    !isConversation(response.conversation) ||
    !Array.isArray(response.messages) ||
    !response.messages.every(isMessage)
  ) {
    throw new ChatApiError("Nemo couldn't read this conversation. Please retry.", null);
  }
  return {
    conversation: response.conversation,
    messages: response.messages,
  };
}

export async function deleteChatConversation(accessToken: string, id: string) {
  const url = `${apiUrl()}/api/chat/conversations/${encodeURIComponent(id)}`;
  const method = "DELETE";
  const authorizationHeaderPresent = Boolean(accessToken);
  console.info("[nemo-chat] request", {
    url: diagnosticUrl(url),
    method,
    authorizationHeaderPresent,
    bodyFields: [],
  });
  let response: Response;
  try {
    response = await fetch(
      url,
      { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } },
    );
    console.info("[nemo-chat] response", {
      url: diagnosticUrl(url),
      method,
      status: response.status,
    });
  } catch (error) {
    console.warn("[nemo-chat] request failed before an HTTP response", {
      url: diagnosticUrl(url),
      method,
      authorizationHeaderPresent,
      responseReceived: false,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    throw new ChatApiError("Nemo couldn't reach the chat service. Check your connection and retry.", null);
  }
  if (response.status === 204) return;
  let message = "Nemo couldn't delete this conversation. Please retry.";
  try {
    const payload: unknown = await response.json();
    if (isRecord(payload) && typeof payload.error === "string") message = payload.error;
  } catch {
    throw new ChatApiError("The chat service returned an unreadable response. Please retry.", response.status);
  }
  if (!response.ok) throw new ChatApiError(message, response.status);
  throw new ChatApiError("Nemo couldn't confirm deletion. Refresh chat history to check.", response.status);
}

export async function sendChatMessage(
  accessToken: string,
  input: { conversationId: string | null; clientMessageId: string; message: string },
) {
  const response = await request<{
    conversationId: unknown;
    userMessage: unknown;
    assistantMessage: unknown;
  }>("/messages", accessToken, {
    method: "POST",
    body: JSON.stringify({
      ...(input.conversationId ? { conversationId: input.conversationId } : {}),
      clientMessageId: input.clientMessageId,
      message: input.message,
      timeZone: currentTimeZone(),
    }),
  });
  if (
    typeof response.conversationId !== "string" ||
    !isMessage(response.userMessage) ||
    !isMessage(response.assistantMessage)
  ) {
    throw new ChatApiError("Nemo returned an incomplete reply. Retry this message safely.", null);
  }
  return {
    conversationId: response.conversationId,
    userMessage: response.userMessage,
    assistantMessage: response.assistantMessage,
  };
}
