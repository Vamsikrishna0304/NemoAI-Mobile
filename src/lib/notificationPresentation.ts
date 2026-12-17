import type { NotificationCategory } from "./notifications.ts";

export type NotificationNavigation =
  | { screen: "insights" }
  | { screen: "activity" }
  | { screen: "goal"; id: string };

export function getNotificationNavigation(data: unknown): NotificationNavigation | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  if (record.targetType === "insights") return { screen: "insights" };
  if (record.targetType === "activity") return { screen: "activity" };
  if (
    record.targetType === "goal" &&
    typeof record.targetId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(record.targetId)
  ) {
    return { screen: "goal", id: record.targetId };
  }
  return null;
}

export function pushRegistrationBlockReason(
  platform: string,
  permissionGranted: boolean,
  projectId: string | null,
): "unsupported" | "permission_denied" | "project_id_missing" | null {
  if (platform === "web") return "unsupported";
  if (!permissionGranted) return "permission_denied";
  if (!projectId?.trim()) return "project_id_missing";
  return null;
}

export function notificationCategoryLabel(category: NotificationCategory) {
  switch (category) {
    case "budget_approaching": return "Budget · approaching";
    case "budget_exceeded": return "Budget · reached";
    case "spending_warning": return "Spending warning";
    case "savings_goal_progress": return "Savings goal · update";
    case "savings_goal_milestone": return "Savings goal · milestone";
    case "recurring_payment": return "Possible recurring payment";
    case "monthly_summary": return "Monthly summary";
  }
}

export function formatNotificationDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
