import { getMobileApiBaseUrl } from "./apiBaseUrl.ts";

export const notificationCategories = [
  "budget_approaching",
  "budget_exceeded",
  "spending_warning",
  "savings_goal_progress",
  "savings_goal_milestone",
  "recurring_payment",
  "monthly_summary",
] as const;

export type NotificationCategory = (typeof notificationCategories)[number];
export type NotificationTarget = "insights" | "activity" | "goal";

export type NotificationPreferences = {
  notificationsEnabled: boolean;
  pushEnabled: boolean;
  budgetApproaching: boolean;
  budgetExceeded: boolean;
  spendingWarning: boolean;
  savingsGoalProgress: boolean;
  savingsGoalMilestone: boolean;
  recurringPayment: boolean;
  monthlySummary: boolean;
  reminderTime: string;
  monthlySummaryTime: string;
  timeZone: string;
};

export type NotificationItem = {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  targetType: NotificationTarget;
  targetId: string | null;
  createdAt: string;
  readAt: string | null;
};

export type NotificationListResult = {
  notifications: NotificationItem[];
  unreadCount: number;
  generationWarning: string | null;
};

export class NotificationsApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.name = "NotificationsApiError";
    this.status = status;
  }
}

export function getDeviceTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function defaultNotificationPreferences(timeZone = getDeviceTimeZone()): NotificationPreferences {
  return {
    notificationsEnabled: true,
    pushEnabled: false,
    budgetApproaching: true,
    budgetExceeded: true,
    spendingWarning: true,
    savingsGoalProgress: true,
    savingsGoalMilestone: true,
    recurringPayment: true,
    monthlySummary: true,
    reminderTime: "09:00",
    monthlySummaryTime: "09:00",
    timeZone,
  };
}

function apiUrl() {
  const isDevelopment = process.env.NODE_ENV === "development";
  try {
    return getMobileApiBaseUrl(process.env.EXPO_PUBLIC_API_URL, isDevelopment);
  } catch (error) {
    throw new NotificationsApiError(
      error instanceof Error ? error.message : "The notifications API URL is not configured.",
      null,
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isPreferences(value: unknown): value is NotificationPreferences {
  return isRecord(value) &&
    typeof value.notificationsEnabled === "boolean" &&
    typeof value.pushEnabled === "boolean" &&
    typeof value.budgetApproaching === "boolean" &&
    typeof value.budgetExceeded === "boolean" &&
    typeof value.spendingWarning === "boolean" &&
    typeof value.savingsGoalProgress === "boolean" &&
    typeof value.savingsGoalMilestone === "boolean" &&
    typeof value.recurringPayment === "boolean" &&
    typeof value.monthlySummary === "boolean" &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value.reminderTime)) &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value.monthlySummaryTime)) &&
    typeof value.timeZone === "string" &&
    value.timeZone.length > 0 &&
    value.timeZone.length <= 64;
}

function isNotificationItem(value: unknown): value is NotificationItem {
  return isRecord(value) &&
    typeof value.id === "string" &&
    notificationCategories.includes(value.category as NotificationCategory) &&
    typeof value.title === "string" &&
    typeof value.body === "string" &&
    (value.targetType === "insights" || value.targetType === "activity" || value.targetType === "goal") &&
    (value.targetId === null || typeof value.targetId === "string") &&
    typeof value.createdAt === "string" &&
    (value.readAt === null || typeof value.readAt === "string");
}

async function request<T>(
  path: string,
  accessToken: string,
  init?: RequestInit,
): Promise<T> {
  const url = `${apiUrl()}/api/notifications${path}`;
  let response: Response;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);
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
  } catch {
    throw new NotificationsApiError(
      controller.signal.aborted
        ? "Notifications took too long to respond. Please retry."
        : "Nemo couldn't reach notifications. Check your connection and retry.",
      null,
    );
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 204) return undefined as T;
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new NotificationsApiError("The notification service returned an unreadable response.", response.status);
  }
  if (!response.ok) {
    const body = isRecord(payload) ? payload : {};
    throw new NotificationsApiError(
      typeof body.error === "string" ? body.error : "Notifications couldn't be updated. Please retry.",
      response.status,
    );
  }
  return payload as T;
}

export async function loadNotificationPreferences(accessToken: string) {
  const response = await request<{ preferences: unknown; persisted: unknown }>(
    "/preferences",
    accessToken,
  );
  if (!isPreferences(response.preferences) || typeof response.persisted !== "boolean") {
    throw new NotificationsApiError("Notification preferences were incomplete. Please retry.", null);
  }
  return { preferences: response.preferences, persisted: response.persisted };
}

export async function saveNotificationPreferences(
  accessToken: string,
  preferences: NotificationPreferences,
) {
  if (!isPreferences(preferences)) {
    throw new NotificationsApiError("Check reminder times and notification settings before saving.", null);
  }
  const response = await request<{ preferences: unknown }>("/preferences", accessToken, {
    method: "PUT",
    body: JSON.stringify(preferences),
  });
  if (!isPreferences(response.preferences)) {
    throw new NotificationsApiError("Saved notification preferences could not be verified.", null);
  }
  return response.preferences;
}

export async function listNotifications(
  accessToken: string,
  options: { limit?: number; category?: NotificationCategory; unreadOnly?: boolean } = {},
): Promise<NotificationListResult> {
  const params = new URLSearchParams();
  if (options.limit !== undefined) params.set("limit", String(options.limit));
  if (options.category) params.set("category", options.category);
  if (options.unreadOnly) params.set("unreadOnly", "true");
  const response = await request<{
    notifications: unknown;
    unreadCount: unknown;
    generationWarning: unknown;
  }>(`/?${params.toString()}`, accessToken);
  if (
    !Array.isArray(response.notifications) ||
    !response.notifications.every(isNotificationItem) ||
    typeof response.unreadCount !== "number" ||
    !Number.isInteger(response.unreadCount) ||
    response.unreadCount < 0 ||
    (response.generationWarning !== null && typeof response.generationWarning !== "string")
  ) {
    throw new NotificationsApiError("Notifications could not be verified. Please retry.", null);
  }
  return {
    notifications: response.notifications,
    unreadCount: response.unreadCount,
    generationWarning: response.generationWarning,
  };
}

export async function markNotificationRead(accessToken: string, id: string) {
  await request(`/${encodeURIComponent(id)}/read`, accessToken, {
    method: "PATCH",
  });
}

export async function markAllNotificationsRead(accessToken: string) {
  const response = await request<{ updated: unknown }>("/read-all", accessToken, {
    method: "POST",
  });
  if (typeof response.updated !== "number" || !Number.isInteger(response.updated) || response.updated < 0) {
    throw new NotificationsApiError("The read status could not be verified.", null);
  }
  return response.updated;
}

export async function deleteNotification(accessToken: string, id: string) {
  await request(`/${encodeURIComponent(id)}`, accessToken, { method: "DELETE" });
}

export async function registerPushToken(accessToken: string, expoPushToken: string) {
  await request("/push-token", accessToken, {
    method: "POST",
    body: JSON.stringify({ expoPushToken }),
  });
}

export async function unregisterPushToken(accessToken: string, expoPushToken: string) {
  await request("/push-token", accessToken, {
    method: "DELETE",
    body: JSON.stringify({ expoPushToken }),
  });
}
