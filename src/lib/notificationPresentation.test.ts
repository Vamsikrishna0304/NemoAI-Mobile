import assert from "node:assert/strict";
import test from "node:test";
import {
  formatNotificationDate,
  getNotificationNavigation,
  notificationCategoryLabel,
  pushRegistrationBlockReason,
} from "./notificationPresentation.ts";

test("notification taps navigate only to allowlisted screens and valid goal IDs", () => {
  assert.deepEqual(getNotificationNavigation({ targetType: "insights" }), { screen: "insights" });
  assert.deepEqual(getNotificationNavigation({ targetType: "activity" }), { screen: "activity" });
  assert.deepEqual(
    getNotificationNavigation({
      targetType: "goal",
      targetId: "11111111-1111-4111-8111-111111111111",
    }),
    { screen: "goal", id: "11111111-1111-4111-8111-111111111111" },
  );
  assert.equal(getNotificationNavigation({ targetType: "https://unknown.example" }), null);
  assert.equal(getNotificationNavigation({ targetType: "goal", targetId: "../../profile" }), null);
});

test("push setup reports unsupported platforms, denied permission, and missing EAS configuration", () => {
  assert.equal(pushRegistrationBlockReason("web", false, null), "unsupported");
  assert.equal(pushRegistrationBlockReason("android", false, "project-id"), "permission_denied");
  assert.equal(pushRegistrationBlockReason("ios", true, null), "project_id_missing");
  assert.equal(pushRegistrationBlockReason("android", true, "project-id"), null);
});

test("notification dates and category names have safe fallbacks", () => {
  assert.equal(notificationCategoryLabel("budget_exceeded"), "Budget · reached");
  assert.equal(formatNotificationDate("not-a-date"), "Date unavailable");
  assert.doesNotThrow(() => formatNotificationDate("2026-12-16T10:00:00.000Z"));
});
