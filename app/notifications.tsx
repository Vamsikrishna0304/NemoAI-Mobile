import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../src/context/AuthContext";
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationItem,
  type NotificationListResult,
} from "../src/lib/notifications";
import {
  formatNotificationDate,
  getNotificationNavigation,
  notificationCategoryLabel,
} from "../src/lib/notificationPresentation";
import { theme } from "../src/theme";

function openTarget(item: NotificationItem) {
  const target = getNotificationNavigation({
    targetType: item.targetType,
    targetId: item.targetId,
  });
  if (!target) return;
  switch (target.screen) {
    case "insights":
      router.push("/(tabs)/insights");
      break;
    case "activity":
      router.push("/(tabs)/activity");
      break;
    case "goal":
      router.push({ pathname: "/goal/form", params: { id: target.id } });
      break;
  }
}

function categoryIcon(category: NotificationItem["category"]) {
  switch (category) {
    case "budget_approaching": return "◔";
    case "budget_exceeded": return "◉";
    case "spending_warning": return "↗";
    case "savings_goal_progress": return "✦";
    case "savings_goal_milestone": return "✓";
    case "recurring_payment": return "↻";
    case "monthly_summary": return "▦";
  }
}

export default function NotificationsScreen() {
  const { session, user } = useAuth();
  const [result, setResult] = useState<NotificationListResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const activeUserId = useRef<string | null>(user?.id ?? null);
  const previousUserId = useRef<string | null>(user?.id ?? null);
  activeUserId.current = user?.id ?? null;

  useEffect(() => {
    const nextUserId = user?.id ?? null;
    if (previousUserId.current === nextUserId) return;
    previousUserId.current = nextUserId;
    setResult(null);
    setError("");
    setBusyId(null);
  }, [user?.id]);

  const refresh = useCallback(async () => {
    if (!session?.access_token || !user) {
      setResult(null);
      setError("");
      setLoading(false);
      return;
    }
    const requestUserId = user.id;
    setLoading(true);
    setError("");
    try {
      const response = await listNotifications(session.access_token);
      if (activeUserId.current !== requestUserId) return;
      setResult(response);
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setError(reason instanceof Error ? reason.message : "Notifications couldn't be loaded. Please retry.");
    } finally {
      if (activeUserId.current === requestUserId) setLoading(false);
    }
  }, [session?.access_token, user]);

  useFocusEffect(useCallback(() => {
    void refresh();
  }, [refresh]));

  async function markAllRead() {
    if (!session?.access_token) return;
    const requestUserId = user?.id;
    if (!requestUserId) return;
    setBusyId("all");
    setError("");
    try {
      await markAllNotificationsRead(session.access_token);
      if (activeUserId.current !== requestUserId) return;
      await refresh();
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setError(reason instanceof Error ? reason.message : "Notifications couldn't be marked as read.");
    } finally {
      if (activeUserId.current === requestUserId) setBusyId(null);
    }
  }

  async function openNotification(item: NotificationItem) {
    if (!session?.access_token) return;
    const requestUserId = user?.id;
    if (!requestUserId) return;
    setBusyId(item.id);
    setError("");
    try {
      if (!item.readAt) await markNotificationRead(session.access_token, item.id);
      if (activeUserId.current !== requestUserId) return;
      openTarget(item);
      await refresh();
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setError(reason instanceof Error ? reason.message : "This notification couldn't be opened. Please retry.");
    } finally {
      if (activeUserId.current === requestUserId) setBusyId(null);
    }
  }

  async function markRead(id: string) {
    if (!session?.access_token || !user) return;
    const requestUserId = user.id;
    setBusyId(id);
    setError("");
    try {
      await markNotificationRead(session.access_token, id);
      if (activeUserId.current !== requestUserId) return;
      await refresh();
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setError(reason instanceof Error ? reason.message : "This notification couldn't be marked as read.");
    } finally {
      if (activeUserId.current === requestUserId) setBusyId(null);
    }
  }

  async function removeNotification(id: string) {
    if (!session?.access_token) return;
    const requestUserId = user?.id;
    if (!requestUserId) return;
    setBusyId(id);
    setError("");
    try {
      await deleteNotification(session.access_token, id);
      if (activeUserId.current !== requestUserId) return;
      await refresh();
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setError(reason instanceof Error ? reason.message : "This notification couldn't be deleted. Please retry.");
    } finally {
      if (activeUserId.current === requestUserId) setBusyId(null);
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹  Back</Text>
        </Pressable>
        <View style={styles.heading}>
          <View style={styles.headingCopy}>
            <Text style={styles.eyebrow}>YOUR ACCOUNT</Text>
            <Text style={styles.title}>Notifications</Text>
            <Text style={styles.subtitle}>
              {result ? `${result.unreadCount} unread · saved financial records only` : "Alerts from records you choose to save."}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: loading }}
            disabled={loading}
            onPress={() => void refresh()}
            style={styles.refreshButton}
          >
            <Text style={styles.refreshText}>{loading ? "…" : "Refresh"}</Text>
          </Pressable>
        </View>

        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => router.push("/notification-settings")} style={styles.settingsButton}>
            <Text style={styles.settingsText}>Preferences</Text>
          </Pressable>
          {result?.unreadCount ? (
            <Pressable
              accessibilityRole="button"
              disabled={busyId === "all"}
              onPress={() => void markAllRead()}
              style={styles.markAllButton}
            >
              <Text style={styles.markAllText}>{busyId === "all" ? "Saving…" : "Mark all read"}</Text>
            </Pressable>
          ) : null}
        </View>

        {!user ? (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>Sign in to view private alerts</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push("/(auth)/login")} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Sign in</Text>
            </Pressable>
          </View>
        ) : null}

        {result?.generationWarning ? (
          <View accessibilityRole="alert" style={styles.warning}>
            <Text style={styles.warningText}>{result.generationWarning}</Text>
          </View>
        ) : null}
        {error ? (
          <View accessibilityRole="alert" style={styles.error}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {user && loading && !result ? (
          <View style={styles.stateCard}>
            <ActivityIndicator color={theme.colors.mint} />
            <Text style={styles.stateText}>Checking your notification centre…</Text>
          </View>
        ) : null}
        {user && !loading && !error && result?.notifications.length === 0 ? (
          <View style={styles.stateCard}>
            <Text style={styles.emptyIcon}>✦</Text>
            <Text style={styles.emptyTitle}>No notifications yet</Text>
            <Text style={styles.stateText}>When saved records support a budget, savings-goal, recurring-payment, or monthly-summary alert, it will appear here.</Text>
          </View>
        ) : null}

        {result?.notifications.map((item) => {
          const unread = !item.readAt;
          return (
            <View key={item.id} style={[styles.notification, unread && styles.notificationUnread]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${unread ? "Unread: " : ""}${item.title}. ${item.body}`}
                disabled={busyId === item.id}
                onPress={() => void openNotification(item)}
                style={styles.notificationMain}
              >
                <View style={styles.notificationTop}>
                  <View style={styles.categoryLabel}>
                    <View style={styles.categoryIcon}><Text style={styles.categoryIconText}>{categoryIcon(item.category)}</Text></View>
                    <Text style={styles.category}>{notificationCategoryLabel(item.category)}</Text>
                  </View>
                  {unread ? <View style={styles.unreadDot} /> : <Text style={styles.readLabel}>READ</Text>}
                </View>
                <Text style={styles.notificationTitle}>{item.title}</Text>
                <Text style={styles.notificationBody}>{item.body}</Text>
                <Text style={styles.date}>{formatNotificationDate(item.createdAt)}</Text>
              </Pressable>
              <View style={styles.notificationActions}>
                {unread ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busyId === item.id}
                    onPress={() => void markRead(item.id)}
                    style={styles.actionButton}
                  >
                    <Text style={styles.markReadText}>Mark as read</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${item.title}`}
                  disabled={busyId === item.id}
                  onPress={() => void removeNotification(item.id)}
                  style={styles.actionButton}
                >
                  <Text style={styles.deleteText}>{busyId === item.id ? "…" : "Delete"}</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  scroll: { flex: 1 },
  content: { flexGrow: 1, width: "100%", maxWidth: 720, alignSelf: "center", padding: 20, paddingTop: 16, paddingBottom: 32 },
  backButton: { alignSelf: "flex-start", paddingVertical: 8, paddingRight: 12 },
  backText: { color: theme.colors.mint, fontSize: 14, fontWeight: "700" },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 12 },
  headingCopy: { flex: 1 },
  eyebrow: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1.6 },
  title: { color: theme.colors.text, fontSize: 27, fontWeight: "800", marginTop: 5 },
  subtitle: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  refreshButton: { backgroundColor: theme.colors.panel, borderRadius: 12, borderWidth: 1, borderColor: theme.colors.border, paddingVertical: 9, paddingHorizontal: 13 },
  refreshText: { color: theme.colors.mint, fontSize: 12, fontWeight: "800" },
  actions: { flexDirection: "row", gap: 9, marginTop: 16, marginBottom: 8 },
  settingsButton: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 11, paddingVertical: 9, paddingHorizontal: 12 },
  settingsText: { color: theme.colors.text, fontSize: 11, fontWeight: "700" },
  markAllButton: { backgroundColor: theme.colors.mintSoft, borderRadius: 11, paddingVertical: 9, paddingHorizontal: 12 },
  markAllText: { color: "#123B43", fontSize: 11, fontWeight: "800" },
  notice: { backgroundColor: theme.colors.panel, borderRadius: 16, padding: 16, marginTop: 10 },
  noticeTitle: { color: theme.colors.text, fontSize: 15, fontWeight: "800" },
  primaryButton: { alignSelf: "flex-start", backgroundColor: theme.colors.mint, borderRadius: 11, paddingVertical: 10, paddingHorizontal: 14, marginTop: 12 },
  primaryButtonText: { color: "#123B43", fontSize: 12, fontWeight: "800" },
  warning: { backgroundColor: "#3A3020", borderColor: "#78613A", borderWidth: 1, borderRadius: 13, padding: 12, marginTop: 10 },
  warningText: { color: "#F5D99A", fontSize: 12, lineHeight: 18 },
  error: { backgroundColor: theme.colors.dangerBackground, borderColor: "#75434C", borderWidth: 1, borderRadius: 13, padding: 12, marginTop: 10 },
  errorText: { color: "#FFB0B0", fontSize: 12, lineHeight: 18 },
  retryButton: { alignSelf: "flex-start", paddingVertical: 8, paddingRight: 10 },
  retryText: { color: theme.colors.mint, fontWeight: "800", fontSize: 12 },
  stateCard: { alignItems: "center", backgroundColor: theme.colors.panel, borderRadius: 18, padding: 24, marginTop: 14 },
  stateText: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 10 },
  emptyIcon: { color: theme.colors.mint, fontSize: 24 },
  emptyTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "800", marginTop: 8 },
  notification: { backgroundColor: theme.colors.panel, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 16, marginTop: 10, overflow: "hidden" },
  notificationUnread: { borderColor: "#4A7C78" },
  notificationMain: { padding: 15 },
  notificationTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  categoryLabel: { flexDirection: "row", alignItems: "center", gap: 7 },
  categoryIcon: { width: 20, height: 20, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "#153B46" },
  categoryIconText: { color: theme.colors.mint, fontSize: 12, fontWeight: "800" },
  category: { color: theme.colors.mintText, fontSize: 9, fontWeight: "800", letterSpacing: 0.9 },
  unreadDot: { width: 8, height: 8, backgroundColor: theme.colors.mint, borderRadius: 4 },
  readLabel: { color: theme.colors.subtle, fontSize: 8, fontWeight: "800", letterSpacing: 1 },
  notificationTitle: { color: theme.colors.text, fontSize: 14, lineHeight: 19, fontWeight: "800", marginTop: 8 },
  notificationBody: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  date: { color: theme.colors.subtle, fontSize: 10, marginTop: 9 },
  notificationActions: { flexDirection: "row", justifyContent: "flex-end", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
  actionButton: { paddingVertical: 10, paddingHorizontal: 15 },
  markReadText: { color: theme.colors.mint, fontSize: 11, fontWeight: "700" },
  deleteText: { color: "#FF9A9A", fontSize: 11, fontWeight: "700" },
});
