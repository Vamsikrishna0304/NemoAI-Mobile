import { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../src/context/AuthContext";
import {
  getCurrentBudgetPeriod,
  loadMonthlyBudgets,
  removeMonthlyBudget,
  saveMonthlyBudget,
  type BudgetCategory,
  type BudgetPeriod,
  type MonthlyBudgetRecord,
  type MonthlyBudgetStatus,
} from "../../src/lib/insights";
import { formatMoney } from "../../src/lib/finance.ts";
import { expenseCategories } from "../../src/types/transaction";
import { theme } from "../../src/theme";

const budgetCategories: BudgetCategory[] = ["Overall", ...expenseCategories];

function shiftMonth(period: BudgetPeriod, offset: number): BudgetPeriod {
  const date = new Date(period.year, period.month - 1 + offset, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

function periodLabel(period: BudgetPeriod) {
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" })
    .format(new Date(period.year, period.month - 1, 15));
}

function formatPercent(value: number) {
  return `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(value)}%`;
}

function ProgressBar({ value, danger }: { value: number; danger: boolean }) {
  const width = `${Math.max(0, Math.min(100, value))}%` as `${number}%`;
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, danger && styles.progressDanger, { width }]} />
    </View>
  );
}

function statusText(status: MonthlyBudgetStatus) {
  switch (status) {
    case "no_expenses": return "No records";
    case "over": return "Over budget";
    case "reached": return "Limit reached";
    case "approaching": return "Approaching limit";
    case "history_incomplete": return "History incomplete";
    case "on_track": return "On track";
  }
}

function BudgetCard({
  budget,
  historyComplete,
  onEdit,
  onDelete,
}: {
  budget: MonthlyBudgetRecord;
  historyComplete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const over = budget.status === "over";
  const warning = over || budget.status === "reached" || budget.status === "approaching";
  const statusColor = budget.status === "history_incomplete"
    ? "#F4D28C"
    : budget.status === "no_expenses"
      ? theme.colors.muted
      : warning
        ? theme.colors.danger
        : theme.colors.mintText;
  return (
    <View style={styles.card}>
      <View style={styles.cardHeading}>
        <Text style={styles.cardTitle}>{budget.category}</Text>
        <Text style={[styles.status, { color: statusColor }]}>{statusText(budget.status)}</Text>
      </View>
      <View style={styles.amountGrid}>
        <View style={styles.amountCell}>
          <Text style={styles.label}>MONTHLY LIMIT</Text>
          <Text style={styles.value}>{formatMoney(budget.amount)}</Text>
        </View>
        <View style={styles.amountCell}>
          <Text style={styles.label}>ACTUAL SPENDING</Text>
          <Text style={styles.value}>{formatMoney(budget.spentAmount)}</Text>
        </View>
        <View style={styles.amountCell}>
          <Text style={styles.label}>{budget.remainingAmount < 0 ? "OVER BY" : "REMAINING"}</Text>
          <Text style={[styles.value, budget.remainingAmount < 0 && styles.negative]}>
            {formatMoney(Math.abs(budget.remainingAmount))}
          </Text>
        </View>
        <View style={styles.amountCell}>
          <Text style={styles.label}>USED</Text>
          <Text style={[styles.value, over && styles.negative]}>
            {historyComplete ? formatPercent(budget.utilizationPercent) : `At least ${formatPercent(budget.utilizationPercent)}`}
          </Text>
        </View>
      </View>
      <ProgressBar value={budget.utilizationPercent} danger={over} />
      {budget.status === "over" ? (
        <Text style={[styles.notice, styles.warning]}>
          Saved expenses have exceeded this month’s limit.
        </Text>
      ) : budget.status === "reached" ? (
        <Text style={[styles.notice, styles.warning]}>
          Saved expenses have used this month’s full limit.
        </Text>
      ) : budget.status === "approaching" ? (
        <Text style={[styles.notice, styles.warning]}>
          Saved expenses have used at least 80% of this month’s limit.
        </Text>
      ) : budget.status === "history_incomplete" ? (
        <Text style={styles.notice}>
          Some expense rows could not be included. The amounts shown are minimums, not a confirmed on-track status.
        </Text>
      ) : budget.status === "no_expenses" ? (
        <Text style={styles.notice}>
          No saved expenses match this budget for the selected month; actual spending is not confirmed.
        </Text>
      ) : (
        <Text style={styles.notice}>
          Spending is calculated from saved transactions in this category for the selected month.
        </Text>
      )}
      {!historyComplete && budget.status !== "history_incomplete" ? (
        <Text style={styles.notice}>
          Transaction history is incomplete; the displayed amounts are minimums.
        </Text>
      ) : null}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onEdit} style={styles.smallButton}>
          <Text style={styles.smallButtonText}>Edit</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onDelete} style={styles.deleteButton}>
          <Text style={styles.deleteButtonText}>Delete</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function BudgetsScreen() {
  const { session, user } = useAuth();
  const [period, setPeriod] = useState(getCurrentBudgetPeriod);
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof loadMonthlyBudgets>> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editorVisible, setEditorVisible] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<BudgetCategory>("Food");
  const [amount, setAmount] = useState("");
  const [editorError, setEditorError] = useState("");
  const [saving, setSaving] = useState(false);
  const activeUserId = useRef<string | null>(user?.id ?? null);
  const requestId = useRef(0);
  activeUserId.current = user?.id ?? null;
  const canGoToPreviousMonth = period.year > 1900 || period.month > 1;
  const canGoToNextMonth = period.year < 2100 || period.month < 12;

  const refresh = useCallback(async () => {
    const currentRequestId = ++requestId.current;
    if (!user || !session?.access_token) {
      setOverview(null);
      setLoading(false);
      setError("");
      return;
    }
    const userId = user.id;
    setLoading(true);
    setError("");
    try {
      const result = await loadMonthlyBudgets(session.access_token, period);
      if (requestId.current !== currentRequestId || activeUserId.current !== userId) return;
      setOverview(result);
    } catch (reason) {
      if (requestId.current !== currentRequestId || activeUserId.current !== userId) return;
      setOverview(null);
      setError(reason instanceof Error ? reason.message : "Your budgets couldn't be loaded. Please retry.");
    } finally {
      if (requestId.current === currentRequestId && activeUserId.current === userId) setLoading(false);
    }
  }, [period, session?.access_token, user]);

  useFocusEffect(useCallback(() => {
    void refresh();
    return undefined;
  }, [refresh]));

  function openEditor(category: BudgetCategory = "Food") {
    const existing = overview?.budgets.find((budget) => budget.category === category);
    setSelectedCategory(category);
    setAmount(existing ? String(existing.amount) : "");
    setEditorError("");
    setEditorVisible(true);
  }

  async function handleSave() {
    if (!user?.id || !session?.access_token) {
      setEditorError("Sign in again before saving a budget.");
      return;
    }
    const normalized = amount.trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(normalized) || Number(normalized) <= 0 ||
        Number(normalized) > 999999999999.99) {
      setEditorError("Enter a positive monthly limit with up to 2 decimal places.");
      return;
    }
    const userId = user.id;
    setSaving(true);
    setEditorError("");
    try {
      await saveMonthlyBudget(session.access_token, {
        category: selectedCategory,
        amount: normalized,
        ...period,
      });
      if (activeUserId.current !== userId) return;
      setEditorVisible(false);
      setMessage(`${selectedCategory} budget saved for ${periodLabel(period)}.`);
      await refresh();
    } catch (reason) {
      if (activeUserId.current !== userId) return;
      setEditorError(reason instanceof Error ? reason.message : "Your budget couldn't be saved. Please retry.");
    } finally {
      if (activeUserId.current === userId) setSaving(false);
    }
  }

  function confirmDelete(budget: MonthlyBudgetRecord) {
    Alert.alert(
      "Delete monthly budget?",
      `Remove the ${budget.category} limit for ${periodLabel(period)}? Saved transactions will not be deleted.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => void handleDelete(budget.category),
        },
      ],
    );
  }

  async function handleDelete(category: BudgetCategory) {
    if (!user?.id || !session?.access_token) {
      setError("Sign in again before deleting a budget.");
      return;
    }
    const userId = user.id;
    setError("");
    setMessage("");
    try {
      await removeMonthlyBudget(session.access_token, category, period);
      if (activeUserId.current !== userId) return;
      setMessage(`${category} budget removed for ${periodLabel(period)}.`);
      await refresh();
    } catch (reason) {
      if (activeUserId.current !== userId) return;
      setError(reason instanceof Error ? reason.message : "Your budget couldn't be deleted. Please retry.");
    }
  }

  function changeCategory(category: BudgetCategory) {
    setSelectedCategory(category);
    const existing = overview?.budgets.find((budget) => budget.category === category);
    setAmount(existing ? String(existing.amount) : "");
    setEditorError("");
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Home"
          onPress={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/home")}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>‹  Home</Text>
        </Pressable>
        <Text style={styles.eyebrow}>SPENDING PLAN</Text>
        <Text style={styles.title}>Monthly budgets</Text>
        <Text style={styles.subtitle}>
          Set category limits and compare them with saved expenses. Onboarding estimates are not budget limits.
        </Text>

        <View style={styles.periodCard}>
          <Text style={styles.periodCaption}>BUDGET MONTH</Text>
          <View style={styles.periodRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              accessibilityState={{ disabled: !canGoToPreviousMonth }}
              disabled={!canGoToPreviousMonth}
              onPress={() => {
                setMessage("");
                setPeriod((current) => shiftMonth(current, -1));
              }}
              style={[styles.monthButton, !canGoToPreviousMonth && styles.disabledButton]}
            >
              <Text style={styles.monthButtonText}>‹</Text>
            </Pressable>
            <Text style={styles.periodLabel}>{periodLabel(period)}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              accessibilityState={{ disabled: !canGoToNextMonth }}
              disabled={!canGoToNextMonth}
              onPress={() => {
                setMessage("");
                setPeriod((current) => shiftMonth(current, 1));
              }}
              style={[styles.monthButton, !canGoToNextMonth && styles.disabledButton]}
            >
              <Text style={styles.monthButtonText}>›</Text>
            </Pressable>
          </View>
        </View>

        {!user ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sign in to manage budgets</Text>
            <Text style={styles.bodyText}>Monthly limits and your saved transactions are private to your account.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push("/(auth)/login")} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Sign in</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {message ? <Text style={styles.successMessage}>{message}</Text> : null}
            {error ? (
              <View style={styles.errorCard}>
                <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
                <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.smallButton}>
                  <Text style={styles.smallButtonText}>Retry</Text>
                </Pressable>
              </View>
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: loading }}
              disabled={loading}
              onPress={() => openEditor()}
              style={[styles.primaryButton, loading && styles.disabledButton]}
            >
              <Text style={styles.primaryButtonText}>+ Create budget</Text>
            </Pressable>

            {loading ? (
              <View style={styles.loading}>
                <ActivityIndicator color={theme.colors.mint} />
                <Text style={styles.bodyText}>Loading saved budgets and transactions…</Text>
              </View>
            ) : overview?.historyComplete === false ? (
              <Text style={styles.incompleteNotice}>
                Only the first 5,000 saved expenses for this month were used. Amounts are minimums, not complete totals.
              </Text>
            ) : null}

            {!loading && overview?.budgets.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>No budgets for {periodLabel(period)}</Text>
                <Text style={styles.bodyText}>
                  Create a category limit to track spending against transactions saved for this month.
                </Text>
              </View>
            ) : null}

            {!loading ? overview?.budgets.map((budget) => (
              <BudgetCard
                key={budget.id}
                budget={budget}
                historyComplete={overview.historyComplete}
                onEdit={() => openEditor(budget.category)}
                onDelete={() => confirmDelete(budget)}
              />
            )) : null}

            {editorVisible ? (
              <View style={styles.card}>
                <View style={styles.cardHeading}>
                  <Text style={styles.cardTitle}>
                    {overview?.budgets.some((budget) => budget.category === selectedCategory) ? "Edit budget" : "Create budget"}
                  </Text>
                  <Pressable accessibilityRole="button" onPress={() => setEditorVisible(false)}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                </View>
                <Text style={styles.bodyText}>For {periodLabel(period)} · saved transactions only</Text>
                <Text style={styles.label}>CATEGORY</Text>
                <View style={styles.categoryChoices}>
                  {budgetCategories.map((category) => (
                    <Pressable
                      key={category}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selectedCategory === category }}
                      onPress={() => changeCategory(category)}
                      style={[
                        styles.categoryChoice,
                        selectedCategory === category && styles.categoryChoiceActive,
                      ]}
                    >
                      <Text style={[
                        styles.categoryChoiceText,
                        selectedCategory === category && styles.categoryChoiceTextActive,
                      ]}>{category}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.label}>MONTHLY LIMIT · INR</Text>
                <TextInput
                  accessibilityLabel="Monthly budget limit"
                  keyboardType="decimal-pad"
                  maxLength={15}
                  onChangeText={(value) => {
                    setAmount(value);
                    setEditorError("");
                  }}
                  placeholder="Enter monthly limit"
                  placeholderTextColor={theme.colors.subtle}
                  selectionColor={theme.colors.mint}
                  style={styles.amountInput}
                  value={amount}
                />
                {editorError ? <Text accessibilityRole="alert" style={styles.errorText}>{editorError}</Text> : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: saving }}
                  disabled={saving}
                  onPress={() => void handleSave()}
                  style={[styles.primaryButton, saving && styles.disabledButton]}
                >
                  {saving
                    ? <ActivityIndicator color={theme.colors.background} />
                    : <Text style={styles.primaryButtonText}>Save budget</Text>}
                </Pressable>
              </View>
            ) : null}
          </>
        )}
        <Text style={styles.footer}>
          Budget totals use saved expense transactions for the selected month. They are not bank balances or onboarding estimates.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 18, paddingTop: 16, paddingBottom: 36, maxWidth: 760, alignSelf: "center", width: "100%" },
  backButton: { alignSelf: "flex-start", paddingVertical: 6, paddingHorizontal: 2, marginBottom: 14 },
  backButtonText: { color: theme.colors.mint, fontSize: 13, fontWeight: "700" },
  eyebrow: { color: theme.colors.mintText, fontSize: 10, letterSpacing: 1.8, fontWeight: "800" },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: "800", marginTop: 5 },
  subtitle: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 7, marginBottom: 14 },
  periodCard: { backgroundColor: theme.colors.panel, borderRadius: 16, padding: 14, marginBottom: 12 },
  periodCaption: { color: theme.colors.subtle, fontSize: 9, letterSpacing: 1, fontWeight: "800", textAlign: "center" },
  periodRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 7 },
  monthButton: { width: 40, height: 38, borderRadius: 10, backgroundColor: "#153B46", alignItems: "center", justifyContent: "center" },
  monthButtonText: { color: theme.colors.mint, fontSize: 25, lineHeight: 28, fontWeight: "700" },
  periodLabel: { color: theme.colors.text, fontSize: 17, fontWeight: "800" },
  card: { backgroundColor: theme.colors.panel, borderRadius: 16, padding: 15, marginTop: 12 },
  cardHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "800", flexShrink: 1 },
  status: { fontSize: 10, fontWeight: "800" },
  amountGrid: { flexDirection: "row", flexWrap: "wrap", marginTop: 14, rowGap: 12 },
  amountCell: { width: "50%" },
  label: { color: theme.colors.subtle, fontSize: 9, letterSpacing: 0.6, fontWeight: "800", marginTop: 10 },
  value: { color: theme.colors.text, fontSize: 14, fontWeight: "800", marginTop: 4 },
  negative: { color: theme.colors.danger },
  progressTrack: { height: 8, borderRadius: 4, backgroundColor: "#203541", overflow: "hidden", marginTop: 12 },
  progressFill: { height: "100%", borderRadius: 4, backgroundColor: theme.colors.mint },
  progressDanger: { backgroundColor: theme.colors.danger },
  notice: { color: theme.colors.muted, fontSize: 11, lineHeight: 16, marginTop: 9 },
  warning: { color: theme.colors.danger },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 12, marginTop: 12 },
  smallButton: { alignSelf: "flex-start", paddingVertical: 7, paddingHorizontal: 11, borderRadius: 9, backgroundColor: "#153B46" },
  smallButtonText: { color: theme.colors.mint, fontSize: 11, fontWeight: "800" },
  deleteButton: { alignSelf: "flex-start", paddingVertical: 7, paddingHorizontal: 11, borderRadius: 9, backgroundColor: theme.colors.dangerBackground },
  deleteButtonText: { color: theme.colors.danger, fontSize: 11, fontWeight: "800" },
  primaryButton: { alignItems: "center", justifyContent: "center", minHeight: 42, borderRadius: 11, backgroundColor: theme.colors.mint, paddingHorizontal: 14, marginTop: 10 },
  primaryButtonText: { color: theme.colors.background, fontSize: 12, fontWeight: "800" },
  disabledButton: { opacity: 0.6 },
  bodyText: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 7 },
  loading: { alignItems: "center", gap: 8, paddingVertical: 20 },
  errorCard: { backgroundColor: theme.colors.dangerBackground, borderRadius: 12, padding: 13, marginTop: 10 },
  errorText: { color: theme.colors.danger, fontSize: 12, lineHeight: 17, marginTop: 8 },
  successMessage: { color: theme.colors.success, fontSize: 12, fontWeight: "700", marginVertical: 8 },
  incompleteNotice: { color: "#F4D28C", fontSize: 11, lineHeight: 16, marginTop: 11 },
  cancelText: { color: theme.colors.muted, fontSize: 11, fontWeight: "700" },
  categoryChoices: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 8 },
  categoryChoice: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 9, paddingVertical: 7, paddingHorizontal: 9 },
  categoryChoiceActive: { backgroundColor: "#153B46", borderColor: theme.colors.mint },
  categoryChoiceText: { color: theme.colors.muted, fontSize: 10, fontWeight: "700" },
  categoryChoiceTextActive: { color: theme.colors.mint },
  amountInput: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 11, backgroundColor: "#0B1C28", color: theme.colors.text, fontSize: 15, paddingVertical: 11, paddingHorizontal: 12, marginTop: 8 },
  footer: { color: theme.colors.subtle, fontSize: 10, lineHeight: 15, textAlign: "center", marginTop: 20 },
});
