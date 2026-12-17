import { useCallback, useEffect, useMemo, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { EmptyState, FinancialError, TransactionRow } from "../../src/components/FinancialCards";
import { NotificationBell } from "../../src/components/NotificationBell";
import { MessageBox } from "../../src/components/ui";
import { useAuth } from "../../src/context/AuthContext";
import { useFinancialData } from "../../src/context/FinancialDataContext";
import { formatMoney, getMonthlySummary, getSavingsGoalProgress, onboardingMonthlyExpenseEstimate } from "../../src/lib/finance.ts";
import { theme } from "../../src/theme";

function Metric({
  label,
  value,
  detail,
  accent = false,
}: {
  label: string;
  value: string;
  detail: string;
  accent?: boolean;
}) {
  return (
    <View style={[styles.metric, accent && styles.metricAccent]}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricDetail}>{detail}</Text>
    </View>
  );
}

function ProgressBar({ progress }: { progress: number }) {
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${Math.min(100, Math.max(progress, 2))}%` }]} />
    </View>
  );
}

function monthLabel() {
  return new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(new Date());
}

export default function DashboardScreen() {
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const { user } = useAuth();
  const [successMessage, setSuccessMessage] = useState("");
  const {
    transactions,
    savingsGoals,
    profile,
    loading,
    error,
    transactionsError,
    savingsGoalsError,
    profileError,
    refresh,
  } = useFinancialData();
  useFocusEffect(useCallback(() => {
    if (user) void refresh();
    return undefined;
  }, [refresh, user]));
  useEffect(() => {
    if (notice !== "goal-saved" && notice !== "goal-removed") return;
    setSuccessMessage(notice === "goal-saved" ? "Savings goal saved." : "Savings goal removed.");
    router.setParams({ notice: undefined });
  }, [notice]);

  const summary = useMemo(() => getMonthlySummary(transactions), [transactions]);
  const expenseEstimate = useMemo(
    () => onboardingMonthlyExpenseEstimate(profile?.profile.expenses),
    [profile],
  );
  const monthHasTransactions = summary.transactionCount > 0;
  const hasIncome = transactions.some((item) => item.type === "income" && item.date.startsWith(summaryDatePrefix()));
  const hasExpenses = transactions.some((item) => item.type === "expense" && item.date.startsWith(summaryDatePrefix()));
  const selfReportedSavings = profile?.profile.savingsDebt.currentSavings.trim();
  const savingsValue = selfReportedSavings ? Number(selfReportedSavings) : null;
  const recent = transactions.slice(0, 5);
  const incomeShare = summary.income > 0
    ? Math.max(0, Math.min(100, (summary.netCashFlow / summary.income) * 100))
    : 0;
  const estimateProgress = expenseEstimate && expenseEstimate > 0
    ? Math.min(100, (summary.expenses / expenseEstimate) * 100)
    : null;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.greeting}>YOUR MONEY, IN FOCUS</Text>
        <View style={styles.headingRow}>
          <View style={styles.headingCopy}>
            <Text style={styles.title}>Monthly overview</Text>
            <Text style={styles.month}>{monthLabel()}</Text>
          </View>
          <View style={styles.headingActions}>
            <NotificationBell />
            <View style={styles.mascot}><Text style={styles.mascotFace}>◕‿◕</Text></View>
          </View>
        </View>

        {!user && (
          <Pressable onPress={() => router.push("/(auth)/login")} style={styles.signInBanner}>
            <Text style={styles.signInTitle}>Sign in to see your finances</Text>
            <Text style={styles.signInText}>Transactions and savings goals are private to your account.</Text>
          </Pressable>
        )}
        {successMessage ? <MessageBox tone="success">{successMessage}</MessageBox> : null}
        {error ? <FinancialError message={error} onRetry={() => void refresh()} /> : null}

        <View style={styles.metricGrid}>
          <Metric label="MONTHLY INCOME · RECORDED" value={transactionsError ? "Unavailable" : hasIncome ? formatMoney(summary.income) : "—"} detail={transactionsError ? "Couldn’t load recorded income" : hasIncome ? "From saved entries" : "No income entries this month"} />
          <Metric label="MONTHLY EXPENSES · RECORDED" value={transactionsError ? "Unavailable" : hasExpenses ? formatMoney(summary.expenses) : "—"} detail={transactionsError ? "Couldn’t load recorded expenses" : hasExpenses ? "From saved entries" : "No expense entries this month"} />
          <Metric label="AVAILABLE BALANCE" value="Not connected" detail="No bank balance connection" />
          <Metric label="SAVINGS · YOU REPORTED" value={savingsValue !== null && Number.isFinite(savingsValue) ? formatMoney(savingsValue) : "Not shared"} detail="From your onboarding profile" accent />
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <Text style={styles.cardTitle}>Monthly savings progress</Text>
            <Text style={styles.tag}>CASH FLOW</Text>
          </View>
          {transactionsError ? (
            <Text style={styles.cardCaption}>Recorded cash flow is unavailable until your transactions load.</Text>
          ) : monthHasTransactions ? (
            <>
              <Text style={[styles.cashFlowValue, summary.netCashFlow < 0 && styles.negative]}>
                {formatMoney(summary.netCashFlow)}
              </Text>
              <Text style={styles.cardCaption}>
                {summary.netCashFlow < 0
                  ? "Recorded expenses are higher than recorded income this month."
                  : "Net from transactions you’ve recorded; this is not a bank or savings-account balance."}
              </Text>
              {summary.income > 0 ? (
                <>
                  <ProgressBar progress={incomeShare} />
                  <Text style={styles.progressCaption}>
                    {summary.netCashFlow >= 0 ? `${Math.round(incomeShare)}% of recorded income remains` : "No positive savings progress from recorded cash flow"}
                    {" · "}No monthly savings target set
                  </Text>
                </>
              ) : null}
            </>
          ) : (
            <Text style={styles.cardCaption}>Add transactions to calculate monthly cash flow. No amounts are estimated here.</Text>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <Text style={styles.cardTitle}>Monthly expense estimate</Text>
            <Text style={styles.tag}>ONBOARDING ESTIMATE</Text>
          </View>
          {profileError ? (
            <Text style={styles.cardCaption}>Your expense estimate could not be loaded. Recorded expenses remain separate.</Text>
          ) : expenseEstimate !== null ? (
            <>
              <View style={styles.budgetLine}>
                <View style={styles.budgetText}>
                  <Text style={styles.budgetLabel}>Your monthly expense estimate</Text>
                  <Text style={styles.budgetValue}>{formatMoney(expenseEstimate)}</Text>
                </View>
                <View style={styles.budgetTextRight}>
                  <Text style={styles.budgetLabel}>Recorded this month</Text>
                  <Text style={styles.budgetValue}>{hasExpenses ? formatMoney(summary.expenses) : "No entries"}</Text>
                </View>
              </View>
              {estimateProgress !== null && hasExpenses ? (
                <>
                  <ProgressBar progress={estimateProgress} />
                  <Text style={styles.progressCaption}>
                    {estimateProgress > 100 ? "Recorded spending is above your estimate." : `${Math.round(estimateProgress)}% of your estimate recorded.`}
                    {" "}This is not a spending limit.
                  </Text>
                </>
              ) : (
                <Text style={styles.cardCaption}>Add expense entries to compare actual records with your estimate.</Text>
              )}
            </>
          ) : (
            <Text style={styles.cardCaption}>
              No expense estimate has been added. You can add estimates in your{" "}
              <Text onPress={() => router.push("/onboarding?edit=1")} style={styles.inlineLink}>financial profile</Text>.
              {" "}Recorded expenses remain separate.
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/(tabs)/budgets")}
            style={styles.chatButton}
          >
            <Text style={styles.chatButtonText}>Manage actual budgets</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <Text style={styles.cardTitle}>Spending by category</Text>
            <Text style={styles.tag}>THIS MONTH</Text>
          </View>
          {transactionsError ? (
            <Text style={styles.cardCaption}>Expense categories are unavailable until your transactions load.</Text>
          ) : summary.expensesByCategory.length ? (
            summary.expensesByCategory.map((item) => (
              <View key={item.category} style={styles.categoryRow}>
                <View style={styles.categoryHeader}>
                  <Text style={styles.categoryName}>{item.category}</Text>
                  <Text style={styles.categoryAmount}>{formatMoney(item.amount)}</Text>
                </View>
                <ProgressBar progress={summary.expenses ? (item.amount / summary.expenses) * 100 : 0} />
              </View>
            ))
          ) : (
            <Text style={styles.cardCaption}>Expense categories will appear here after you add expenses this month.</Text>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <Text style={styles.cardTitle}>Savings goals</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push("/goal/form")} style={styles.textButton}>
              <Text style={styles.textButtonLabel}>+ Add goal</Text>
            </Pressable>
          </View>
          {savingsGoalsError ? (
            <EmptyState title="Savings goals unavailable" description="We couldn’t verify your saved goals. Retry to load them." action="Try again" onAction={() => void refresh()} />
          ) : savingsGoals.length ? (
            savingsGoals.map((goal) => {
              const progress = getSavingsGoalProgress(goal);
              return (
                <Pressable
                  key={goal.id}
                  accessibilityRole="button"
                  onPress={() => router.push(`/goal/form?id=${goal.id}`)}
                  style={styles.goalRow}
                >
                  <View style={styles.categoryHeader}>
                    <Text style={styles.categoryName}>{goal.title}</Text>
                    <Text style={styles.categoryAmount}>{progress}%</Text>
                  </View>
                  <ProgressBar progress={progress} />
                  <Text style={styles.goalDetail}>{formatMoney(goal.currentAmount)} of {formatMoney(goal.targetAmount)} · entered by you</Text>
                </Pressable>
              );
            })
          ) : (
            <EmptyState
              title="No savings goals set"
              description="Set a target and your current saved amount to see progress. Nemo won’t guess either number."
              action="Create a savings goal"
              onAction={() => router.push("/goal/form")}
            />
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.cardHeading}>
            <Text style={styles.cardTitle}>Recent transactions</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/activity")} style={styles.textButton}>
              <Text style={styles.textButtonLabel}>See all</Text>
            </Pressable>
          </View>
          {loading && transactions.length === 0 ? (
            <Text style={styles.cardCaption}>Loading your records…</Text>
          ) : !user ? (
            <EmptyState title="Sign in to view activity" description="Your records are private to your account." action="Sign in" onAction={() => router.push("/(auth)/login")} />
          ) : transactionsError && transactions.length === 0 ? (
            <EmptyState title="Records unavailable" description="We couldn’t verify whether you have transactions. Retry to load your account data." action="Try again" onAction={() => void refresh()} />
          ) : recent.length ? (
            recent.map((transaction) => (
              <TransactionRow
                key={transaction.id}
                transaction={transaction}
                onPress={() => router.push(`/transaction/${transaction.id}`)}
              />
            ))
          ) : (
            <EmptyState
              title="No transactions yet"
              description="Your dashboard will update when you add a real income or expense."
              action="Add a transaction"
              onAction={() => router.push("/transaction/form?type=expense")}
            />
          )}
          {user ? (
            <View style={styles.quickActions}>
              <Pressable onPress={() => router.push("/transaction/form?type=income")} style={styles.quickAction}>
                <Text style={styles.quickActionText}>+ Add income</Text>
              </Pressable>
              <Pressable onPress={() => router.push("/transaction/form?type=expense")} style={styles.quickAction}>
                <Text style={styles.quickActionText}>− Add expense</Text>
              </Pressable>
            </View>
          ) : null}
        </View>

        <View style={styles.insightCard}>
          <Text style={styles.insightTag}>SAVED RECORDS · RULE-BASED</Text>
          <Text style={styles.insightTitle}>Your spending patterns</Text>
          <Text style={styles.insightText}>Explore recorded trends, budgets you set, possible recurring expenses, and savings-goal progress. Missing records are never filled with estimates.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/insights")} style={styles.chatButton}>
            <Text style={styles.chatButtonText}>View insights</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => router.replace("/(tabs)/nemo")} style={styles.chatButton}>
            <Text style={styles.chatButtonText}>Visit Nemo</Text>
          </Pressable>
        </View>
        <Text style={styles.disclaimer}>Recorded totals use saved transactions only. Estimates are labeled separately.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function summaryDatePrefix() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 20, paddingTop: 24, paddingBottom: 38, maxWidth: 720, alignSelf: "center", width: "100%" },
  greeting: { color: theme.colors.mintText, fontSize: 10, letterSpacing: 1.8, fontWeight: "800" },
  headingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 8, marginBottom: 17 },
  headingCopy: { flex: 1 },
  headingActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: theme.colors.text, fontSize: 27, fontWeight: "800" },
  month: { color: theme.colors.muted, fontSize: 13, marginTop: 5 },
  mascot: { width: 48, height: 48, borderRadius: 24, backgroundColor: theme.colors.mintSoft, alignItems: "center", justifyContent: "center" },
  mascotFace: { color: "#123B43", fontSize: 18, fontWeight: "700" },
  signInBanner: { backgroundColor: "#102A35", borderRadius: 16, padding: 15, marginBottom: 14 },
  signInTitle: { color: theme.colors.mint, fontSize: 14, fontWeight: "800" },
  signInText: { color: theme.colors.muted, fontSize: 12, marginTop: 5 },
  metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 12 },
  metric: { backgroundColor: theme.colors.panel, borderRadius: 16, padding: 14, width: "48%", flexGrow: 1, minHeight: 116 },
  metricAccent: { backgroundColor: "#153B46" },
  metricLabel: { color: theme.colors.muted, fontSize: 9, lineHeight: 14, letterSpacing: 0.7, fontWeight: "800" },
  metricValue: { color: theme.colors.text, fontSize: 19, fontWeight: "800", marginTop: 11 },
  metricDetail: { color: theme.colors.subtle, fontSize: 10, lineHeight: 15, marginTop: 5 },
  card: { backgroundColor: theme.colors.panel, borderRadius: 18, padding: 16, marginTop: 12 },
  cardHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10 },
  cardTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "800", flexShrink: 1 },
  tag: { color: theme.colors.mintText, fontSize: 8, letterSpacing: 0.6, fontWeight: "800", textAlign: "right", flexShrink: 1 },
  cashFlowValue: { color: theme.colors.mint, fontSize: 25, fontWeight: "800", marginTop: 4 },
  negative: { color: "#FF9A9A" },
  cardCaption: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: "#203541", overflow: "hidden", marginTop: 9 },
  progressFill: { height: "100%", borderRadius: 4, backgroundColor: theme.colors.mint },
  progressCaption: { color: theme.colors.subtle, fontSize: 10, lineHeight: 16, marginTop: 7 },
  budgetLine: { flexDirection: "row", gap: 12, justifyContent: "space-between", marginVertical: 6 },
  budgetText: { flex: 1 },
  budgetTextRight: { flex: 1, alignItems: "flex-end" },
  budgetLabel: { color: theme.colors.subtle, fontSize: 10, lineHeight: 15 },
  budgetValue: { color: theme.colors.text, fontSize: 14, fontWeight: "800", marginTop: 4 },
  inlineLink: { color: theme.colors.mint, fontWeight: "700" },
  categoryRow: { marginTop: 10 },
  categoryHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  categoryName: { color: theme.colors.text, fontSize: 12, fontWeight: "700", flexShrink: 1 },
  categoryAmount: { color: theme.colors.muted, fontSize: 11, fontWeight: "700" },
  goalRow: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border },
  goalDetail: { color: theme.colors.subtle, fontSize: 10, marginTop: 6 },
  textButton: { padding: 5 },
  textButtonLabel: { color: theme.colors.mint, fontSize: 11, fontWeight: "800" },
  quickActions: { flexDirection: "row", gap: 8, marginTop: 12 },
  quickAction: { borderWidth: 1, borderColor: theme.colors.border, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 11 },
  quickActionText: { color: theme.colors.mint, fontSize: 11, fontWeight: "700" },
  insightCard: { backgroundColor: "#D9F5ED", borderRadius: 18, padding: 17, marginTop: 12 },
  insightTag: { color: "#42666A", fontSize: 9, letterSpacing: 1, fontWeight: "800" },
  insightTitle: { color: "#10343A", fontSize: 16, fontWeight: "800", marginTop: 8 },
  insightText: { color: "#42666A", fontSize: 12, lineHeight: 18, marginTop: 6 },
  chatButton: { alignSelf: "flex-start", backgroundColor: "#123B43", borderRadius: 11, paddingVertical: 10, paddingHorizontal: 14, marginTop: 12 },
  chatButtonText: { color: theme.colors.mintSoft, fontSize: 11, fontWeight: "800" },
  disclaimer: { color: theme.colors.subtle, fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 19 },
});
