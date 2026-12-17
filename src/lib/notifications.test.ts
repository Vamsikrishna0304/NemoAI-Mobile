import assert from "node:assert/strict";
import test from "node:test";
import {
  defaultNotificationPreferences,
  deleteNotification,
  listNotifications,
  loadNotificationPreferences,
  markAllNotificationsRead,
  markNotificationRead,
  registerPushToken,
  saveNotificationPreferences,
  unregisterPushToken,
  NotificationsApiError,
} from "./notifications.ts";
import { resolveMobileApiBaseUrl } from "./apiBaseUrl.ts";

const userPreferences = {
  ...defaultNotificationPreferences("Asia/Kolkata"),
  notificationsEnabled: true,
  pushEnabled: false,
};

function item() {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    category: "budget_approaching",
    title: "Budget approaching",
    body: "Review Insights.",
    targetType: "insights",
    targetId: null,
    createdAt: "2026-12-16T08:30:00.000Z",
    readAt: null,
  };
}

test("development notification API uses Expo's LAN host instead of Android localhost", () => {
  assert.equal(
    resolveMobileApiBaseUrl(undefined, "192.168.1.25:8081", true),
    "http://192.168.1.25:4000",
  );
  assert.equal(
    resolveMobileApiBaseUrl("http://localhost:4000", "192.168.1.25:8081", true),
    "http://192.168.1.25:4000",
  );
  assert.throws(
    () => resolveMobileApiBaseUrl(undefined, "localhost:8081", true),
    /Android Expo Go.*LAN IP/,
  );
  assert.equal(
    resolveMobileApiBaseUrl("https://api.nemo.example/", undefined, false),
    "https://api.nemo.example",
  );
});

test("missing API configuration reports setup guidance without making a request", async () => {
  const previousUrl = process.env.EXPO_PUBLIC_API_URL;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousFetch = globalThis.fetch;
  let fetchCalled = false;
  delete process.env.EXPO_PUBLIC_API_URL;
  process.env.NODE_ENV = "test";
  globalThis.fetch = async () => {
    fetchCalled = true;
    return new Response(null, { status: 500 });
  };
  try {
    await assert.rejects(
      listNotifications("user-session-token"),
      (error) => error instanceof NotificationsApiError &&
        error.status === null &&
        /Android Expo Go.*LAN IP/.test(error.message),
    );
    assert.equal(fetchCalled, false);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previousUrl;
    process.env.NODE_ENV = previousNodeEnv ?? "";
  }
});

test("notification API reads owner-scoped results with the authenticated token", async () => {
  const previousUrl = process.env.EXPO_PUBLIC_API_URL;
  const previousFetch = globalThis.fetch;
  process.env.EXPO_PUBLIC_API_URL = "https://nemo.example/";
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), "https://nemo.example/api/notifications/?limit=10&unreadOnly=true");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer user-session-token");
    return new Response(JSON.stringify({
      notifications: [item()],
      unreadCount: 1,
      generationWarning: null,
    }), { status: 200 });
  };
  try {
    const result = await listNotifications("user-session-token", { limit: 10, unreadOnly: true });
    assert.equal(result.notifications.length, 1);
    assert.equal(result.unreadCount, 1);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previousUrl;
  }
});

test("notification preferences round-trip without client-supplied identity", async () => {
  const previousUrl = process.env.EXPO_PUBLIC_API_URL;
  const previousFetch = globalThis.fetch;
  process.env.EXPO_PUBLIC_API_URL = "https://nemo.example";
  const savedPayloads: Array<Record<string, unknown>> = [];
  globalThis.fetch = async (_input, init) => {
    if (init?.method === "PUT") {
      savedPayloads.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({ preferences: userPreferences }), { status: 200 });
    }
    return new Response(JSON.stringify({ preferences: userPreferences, persisted: false }), { status: 200 });
  };
  try {
    const loaded = await loadNotificationPreferences("user-session-token");
    assert.equal(loaded.persisted, false);
    await saveNotificationPreferences("user-session-token", userPreferences);
    assert.equal(savedPayloads[0]?.userId, undefined);
    assert.equal(savedPayloads[0]?.timeZone, "Asia/Kolkata");
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previousUrl;
  }
});

test("notification mutations use bounded authenticated endpoints", async () => {
  const previousUrl = process.env.EXPO_PUBLIC_API_URL;
  const previousFetch = globalThis.fetch;
  process.env.EXPO_PUBLIC_API_URL = "https://nemo.example";
  const calls: string[] = [];
  globalThis.fetch = async (input, init) => {
    calls.push(`${init?.method}:${String(input)}`);
    return init?.method === "POST"
      ? new Response(JSON.stringify({ updated: 2 }), { status: 200 })
      : new Response(null, { status: 204 });
  };
  try {
    await markNotificationRead("user-session-token", item().id);
    assert.equal(await markAllNotificationsRead("user-session-token"), 2);
    await deleteNotification("user-session-token", item().id);
    await registerPushToken("user-session-token", "ExpoPushToken[abc12345-Token_1]");
    await unregisterPushToken("user-session-token", "ExpoPushToken[abc12345-Token_1]");
    assert.deepEqual(calls.map((call) => call.split(":")[0]), ["PATCH", "POST", "DELETE", "POST", "DELETE"]);
    assert.ok(calls[0].includes("/11111111-1111-4111-8111-111111111111/read"));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previousUrl;
  }
});

test("notification API rejects malformed records and settings", async () => {
  const previousUrl = process.env.EXPO_PUBLIC_API_URL;
  const previousFetch = globalThis.fetch;
  process.env.EXPO_PUBLIC_API_URL = "https://nemo.example";
  globalThis.fetch = async () => new Response(JSON.stringify({
    notifications: [{ ...item(), targetType: "javascript:alert(1)" }],
    unreadCount: 0,
    generationWarning: null,
  }), { status: 200 });
  try {
    await assert.rejects(listNotifications("user-session-token"));
    await assert.rejects(saveNotificationPreferences(
      "user-session-token",
      { ...userPreferences, reminderTime: "99:99" },
    ));
  } finally {
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previousUrl;
  }
});
