import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../src/context/AuthContext";
import {
  defaultNotificationPreferences,
  getDeviceTimeZone,
  loadNotificationPreferences,
  saveNotificationPreferences,
  type NotificationPreferences,
} from "../src/lib/notifications";
import {
  hasCurrentDevicePushRegistration,
  registerCurrentDeviceForPush,
  removeCurrentDevicePushRegistration,
} from "../src/lib/pushNotifications";
import { theme } from "../src/theme";

type ToggleKey =
  | "notificationsEnabled"
  | "budgetApproaching"
  | "budgetExceeded"
  | "spendingWarning"
  | "savingsGoalProgress"
  | "savingsGoalMilestone"
  | "recurringPayment"
  | "monthlySummary";

const categoryRows: Array<{ key: ToggleKey; title: string; detail: string }> = [
  { key: "budgetApproaching", title: "Budget approaching", detail: "When recorded spending uses at least 80% of a budget you set." },
  { key: "budgetExceeded", title: "Budget reached", detail: "When recorded spending reaches or exceeds a budget you set." },
  { key: "spendingWarning", title: "Early spending warning", detail: "When a budget is at least half used before mid-month." },
  { key: "savingsGoalProgress", title: "Savings goal updates", detail: "When a saved goal record changes; progress uses amounts you entered." },
  { key: "savingsGoalMilestone", title: "Savings goal milestones", detail: "At 25%, 50%, 75%, and 100% of a saved goal target." },
  { key: "recurringPayment", title: "Possible recurring payments", detail: "Only after at least three similar dated payments show a stable cadence." },
  { key: "monthlySummary", title: "Monthly summary", detail: "On the first day of each month, if the prior month has saved transactions." },
];

function ToggleRow({
  title,
  detail,
  value,
  disabled,
  onChange,
}: {
  title: string;
  detail: string;
  value: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={styles.toggleCopy}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: "#2B414C", true: "#4B8F83" }}
        thumbColor={value ? theme.colors.mint : "#A7B7BC"}
      />
    </View>
  );
}

export default function NotificationSettingsScreen() {
  const { session, user } = useAuth();
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [persisted, setPersisted] = useState(false);
  const [deviceRegistered, setDeviceRegistered] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [error, setError] = useState("");
  const [pushMessage, setPushMessage] = useState("");
  const [success, setSuccess] = useState("");
  const activeUserId = useRef<string | null>(user?.id ?? null);
  const previousUserId = useRef<string | null>(user?.id ?? null);
  activeUserId.current = user?.id ?? null;

  useEffect(() => {
    const nextUserId = user?.id ?? null;
    if (previousUserId.current === nextUserId) return;
    previousUserId.current = nextUserId;
    setPreferences(null);
    setPersisted(false);
    setDeviceRegistered(false);
    setError("");
    setPushMessage("");
    setSuccess("");
    setLoading(false);
    setSaving(false);
    setPushBusy(false);
  }, [user?.id]);

  const refresh = useCallback(async () => {
    if (!user || !session?.access_token) {
      setPreferences(null);
      setPersisted(false);
      setLoading(false);
      return;
    }
    const requestUserId = user.id;
    setLoading(true);
    setError("");
    try {
      const result = await loadNotificationPreferences(session.access_token);
      const nextPreferences = result.persisted
        ? result.preferences
        : { ...result.preferences, timeZone: getDeviceTimeZone() };
      const hasDeviceToken = await hasCurrentDevicePushRegistration(requestUserId);
      if (activeUserId.current !== requestUserId) return;
      setPreferences(nextPreferences);
      setPersisted(result.persisted);
      setDeviceRegistered(hasDeviceToken);
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setError(reason instanceof Error ? reason.message : "Notification settings couldn't be loaded. Please retry.");
    } finally {
      if (activeUserId.current === requestUserId) setLoading(false);
    }
  }, [session?.access_token, user]);

  useFocusEffect(useCallback(() => {
    void refresh();
  }, [refresh]));

  function updateToggle(key: ToggleKey, value: boolean) {
    setSuccess("");
    setPreferences((current) => current ? { ...current, [key]: value } : current);
  }

  async function save() {
    if (!session?.access_token || !user || !preferences) return;
    const requestUserId = user.id;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const saved = await saveNotificationPreferences(session.access_token, preferences);
      if (activeUserId.current !== requestUserId) return;
      setPreferences(saved);
      setPersisted(true);
      setSuccess("Notification preferences saved.");
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setError(reason instanceof Error ? reason.message : "Your preferences couldn't be saved. Please retry.");
    } finally {
      if (activeUserId.current === requestUserId) setSaving(false);
    }
  }

  async function togglePush(enabled: boolean) {
    if (!session?.access_token || !user || !preferences) return;
    const requestUserId = user.id;
    setPushBusy(true);
    setPushMessage("");
    setError("");
    setSuccess("");
    try {
      if (enabled) {
        await registerCurrentDeviceForPush(session.access_token, requestUserId);
        if (activeUserId.current !== requestUserId) return;
        const next = { ...preferences, pushEnabled: true };
        const saved = await saveNotificationPreferences(session.access_token, next);
        if (activeUserId.current !== requestUserId) return;
        setPreferences(saved);
        setPersisted(true);
        setDeviceRegistered(true);
        setSuccess("Push is enabled for this account and device.");
      } else {
        await removeCurrentDevicePushRegistration(session.access_token, requestUserId);
        if (activeUserId.current !== requestUserId) return;
        const next = { ...preferences, pushEnabled: false };
        const saved = await saveNotificationPreferences(session.access_token, next);
        if (activeUserId.current !== requestUserId) return;
        setPreferences(saved);
        setPersisted(true);
        setDeviceRegistered(false);
        setSuccess("Push notifications are disabled for this account.");
      }
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setPushMessage(reason instanceof Error ? reason.message : "This device's push setting couldn't be changed.");
    } finally {
      if (activeUserId.current === requestUserId) setPushBusy(false);
    }
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
        <View style={styles.content}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>‹  Back</Text>
          </Pressable>
          <Text style={styles.title}>Notification preferences</Text>
          <View style={styles.notice}>
            <Text style={styles.noticeText}>Sign in to save notification preferences to your private account.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push("/(auth)/login")} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Sign in</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹  Back</Text>
        </Pressable>
        <Text style={styles.eyebrow}>MAKE IT YOURS</Text>
        <Text style={styles.title}>Notification preferences</Text>
        <Text style={styles.subtitle}>Alerts use saved transactions, budgets you set, and goal amounts you entered. Estimates never trigger alerts.</Text>

        {error ? (
          <View accessibilityRole="alert" style={styles.error}>
            <Text style={styles.errorText}>{error}</Text>
            {!preferences ? (
              <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.retryButton}>
                <Text style={styles.retryText}>Try again</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {pushMessage ? <View accessibilityRole="alert" style={styles.error}><Text style={styles.errorText}>{pushMessage}</Text></View> : null}
        {success ? <View accessibilityRole="status" style={styles.success}><Text style={styles.successText}>{success}</Text></View> : null}

        {loading && !preferences ? (
          <View style={styles.loading}>
            <ActivityIndicator color={theme.colors.mint} />
            <Text style={styles.rowDetail}>Loading your preferences…</Text>
          </View>
        ) : null}

        {preferences ? (
          <>
            <View style={styles.card}>
              <ToggleRow
                title="Notifications"
                detail="Pause or resume all in-app and scheduled financial alerts."
                value={preferences.notificationsEnabled}
                onChange={(value) => updateToggle("notificationsEnabled", value)}
              />
              <View style={styles.divider} />
              {categoryRows.map((row) => (
                <View key={row.key}>
                  <ToggleRow
                    title={row.title}
                    detail={row.detail}
                    value={preferences[row.key]}
                    disabled={!preferences.notificationsEnabled}
                    onChange={(value) => updateToggle(row.key, value)}
                  />
                  {row.key !== "monthlySummary" ? <View style={styles.divider} /> : null}
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Reminder times</Text>
              <Text style={styles.rowDetail}>Times are in {preferences.timeZone} (your device's local time on first setup).</Text>
              <View style={styles.timeRow}>
                <View style={styles.timeCopy}>
                  <Text style={styles.rowTitle}>Budget and recurring reminders</Text>
                  <Text style={styles.rowDetail}>Daily scheduler checks at this time.</Text>
                </View>
                <TextInput
                  accessibilityLabel="Budget and recurring reminder time"
                  value={preferences.reminderTime}
                  onChangeText={(value) => setPreferences((current) => current ? { ...current, reminderTime: value } : current)}
                  placeholder="09:00"
                  placeholderTextColor={theme.colors.subtle}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  style={styles.timeInput}
                />
              </View>
              <View style={styles.timeRow}>
                <View style={styles.timeCopy}>
                  <Text style={styles.rowTitle}>Monthly summary</Text>
                  <Text style={styles.rowDetail}>On the first day of the month, if records exist.</Text>
                </View>
                <TextInput
                  accessibilityLabel="Monthly summary time"
                  value={preferences.monthlySummaryTime}
                  onChangeText={(value) => setPreferences((current) => current ? { ...current, monthlySummaryTime: value } : current)}
                  placeholder="09:00"
                  placeholderTextColor={theme.colors.subtle}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  style={styles.timeInput}
                />
              </View>
              <Text style={styles.timeHint}>Use 24-hour HH:MM. Your time zone is saved with these settings.</Text>
            </View>

            <View style={styles.card}>
              <ToggleRow
                title="Push on this account"
                detail={deviceRegistered
                  ? "This device is registered. OS permissions and EAS push credentials are still required."
                  : "Enable only after allowing device notifications and configuring an EAS project ID."}
                value={preferences.pushEnabled}
                disabled={pushBusy}
                onChange={(value) => void togglePush(value)}
              />
              {pushBusy ? <ActivityIndicator color={theme.colors.mint} style={styles.pushSpinner} /> : null}
              {preferences.pushEnabled && !deviceRegistered ? (
                <Pressable accessibilityRole="button" onPress={() => void togglePush(true)} style={styles.setupDevice}>
                  <Text style={styles.setupDeviceText}>Set up push on this device</Text>
                </Pressable>
              ) : null}
              <Text style={styles.timeHint}>Web supports in-app notifications only. Push delivery needs an EAS project, platform credentials, and the backend scheduler.</Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: saving }}
              disabled={saving}
              onPress={() => void save()}
              style={[styles.saveButton, saving && styles.disabledButton]}
            >
              <Text style={styles.saveText}>{saving ? "Saving…" : persisted ? "Save preferences" : "Save notification preferences"}</Text>
            </Pressable>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { flexGrow: 1, width: "100%", maxWidth: 720, alignSelf: "center", padding: 20, paddingTop: 16, paddingBottom: 36 },
  backButton: { alignSelf: "flex-start", paddingVertical: 8, paddingRight: 12, marginBottom: 12 },
  backText: { color: theme.colors.mint, fontSize: 14, fontWeight: "700" },
  eyebrow: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1.6 },
  title: { color: theme.colors.text, fontSize: 27, fontWeight: "800", marginTop: 5 },
  subtitle: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6, marginBottom: 14 },
  card: { backgroundColor: theme.colors.panel, borderRadius: 17, padding: 14, marginTop: 10 },
  toggleRow: { minHeight: 58, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 10 },
  toggleCopy: { flex: 1 },
  rowTitle: { color: theme.colors.text, fontSize: 12, fontWeight: "800" },
  rowDetail: { color: theme.colors.muted, fontSize: 10, lineHeight: 15, marginTop: 3 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border },
  sectionTitle: { color: theme.colors.text, fontSize: 15, fontWeight: "800", marginBottom: 5 },
  timeRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 14 },
  timeCopy: { flex: 1 },
  timeInput: { width: 75, backgroundColor: "#0A1924", borderWidth: 1, borderColor: theme.colors.border, color: theme.colors.text, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 10, textAlign: "center", fontSize: 13, fontWeight: "700" },
  timeHint: { color: theme.colors.subtle, fontSize: 10, lineHeight: 15, marginTop: 13 },
  pushSpinner: { alignSelf: "flex-end", marginBottom: 8 },
  setupDevice: { alignSelf: "flex-start", borderWidth: 1, borderColor: theme.colors.border, borderRadius: 10, paddingVertical: 9, paddingHorizontal: 11 },
  setupDeviceText: { color: theme.colors.mint, fontSize: 11, fontWeight: "800" },
  saveButton: { alignItems: "center", backgroundColor: theme.colors.mint, borderRadius: 14, paddingVertical: 14, marginTop: 14 },
  saveText: { color: "#123B43", fontSize: 13, fontWeight: "800" },
  disabledButton: { opacity: 0.6 },
  loading: { alignItems: "center", padding: 25 },
  notice: { backgroundColor: theme.colors.panel, borderRadius: 16, padding: 16, marginTop: 12 },
  noticeText: { color: theme.colors.muted, fontSize: 13, lineHeight: 19 },
  primaryButton: { alignSelf: "flex-start", backgroundColor: theme.colors.mint, borderRadius: 11, paddingVertical: 10, paddingHorizontal: 14, marginTop: 12 },
  primaryButtonText: { color: "#123B43", fontSize: 12, fontWeight: "800" },
  error: { backgroundColor: theme.colors.dangerBackground, borderColor: "#75434C", borderWidth: 1, borderRadius: 13, padding: 12, marginTop: 10 },
  errorText: { color: "#FFB0B0", fontSize: 12, lineHeight: 18 },
  retryButton: { alignSelf: "flex-start", paddingVertical: 8, paddingRight: 10 },
  retryText: { color: theme.colors.mint, fontSize: 12, fontWeight: "800" },
  success: { backgroundColor: "#153B46", borderRadius: 13, padding: 12, marginTop: 10 },
  successText: { color: theme.colors.mint, fontSize: 12, fontWeight: "700" },
});
