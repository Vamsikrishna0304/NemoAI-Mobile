import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import type { ReactNode } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { NotificationBell } from "../../src/components/NotificationBell";
import { router, useFocusEffect } from "expo-router";
import { useAuth } from "../../src/context/AuthContext";
import {
  explainFinancialInsight,
  getCurrentBudgetPeriod,
  loadFinancialInsights,
  removeMonthlyBudget,
  saveMonthlyBudget,
  type BudgetCategory,
  type FinancialInsight,
  type FinancialInsightsSnapshot,
  type InsightFact,
} from "../../src/lib/insights";
import { formatMoney, formatTransactionDate } from "../../src/lib/finance.ts";
import { expenseCategories } from "../../src/types/transaction";
import { theme } from "../../src/theme";

const budgetCategories: BudgetCategory[] = ["Overall", ...expenseCategories];

function formatPercent(value: number) {
  return `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(value)}%`;
}

function displayFact(fact: InsightFact) {
  if (fact.format === "currency" && typeof fact.value === "number") return formatMoney(fact.value);
  if (fact.format === "percent" && typeof fact.value === "number") return formatPercent(fact.value);
  if (fact.format === "count" && typeof fact.value === "number") return String(fact.value);
  return String(fact.value);
}

function dateRangeLabel(period: { from: string; to: string }) {
  if (period.from === period.to) return formatTransactionDate(period.from);
  return `${formatTransactionDate(period.from)} – ${formatTransactionDate(period.to)}`;
}

function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

function SectionTitle({ title, detail }: { title: string; detail?: string }) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {detail ? <Text style={styles.sectionDetail}>{detail}</Text> : null}
    </View>
  );
}

function ProgressBar({ value, danger = false }: { value: number; danger?: boolean }) {
  const width = `${Math.max(0, Math.min(100, value))}%` as `${number}%`;
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, danger && styles.progressDanger, { width }]} />
    </View>
  );
}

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
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricDetail}>{detail}</Text>
    </View>
  );
}

function InsightCard({
  insight,
  onAsk,
  onExplain,
  explanation,
  explanationError,
  explaining,
}: {
  insight: FinancialInsight;
  onAsk: () => void;
  onExplain: () => void;
  explanation?: string;
  explanationError?: string;
  explaining: boolean;
}) {
  return (
    <View style={styles.insightCard}>
      <View style={styles.insightTopline}>
        <Text style={styles.insightKind}>{insight.kind.toUpperCase()}</Text>
        <Text style={[
          styles.priority,
          insight.priority === "high" && styles.priorityHigh,
          insight.priority === "medium" && styles.priorityMedium,
        ]}>
          {insight.priority === "high" ? "PRIORITY · HIGH" : insight.priority === "medium" ? "PRIORITY · REVIEW" : "PRIORITY · LOW"}
        </Text>
      </View>
      <Text style={styles.insightTitle}>{insight.title}</Text>
      <Text style={styles.insightSummary}>{insight.summary}</Text>
      <View style={styles.evidence}>
        {insight.facts.map((item, index) => (
          <View key={`${item.label}-${index}`} style={styles.factRow}>
            <Text style={styles.factLabel}>{item.label}</Text>
            <Text style={styles.factValue}>{displayFact(item)}</Text>
          </View>
        ))}
      </View>
      {insight.period ? (
        <Text style={styles.periodLabel}>Period: {dateRangeLabel(insight.period)}</Text>
      ) : null}
      <Text style={styles.whyLabel}>WHY THIS APPEARED</Text>
      <Text style={styles.whyText}>{insight.reason}</Text>
      {explanation ? (
        <View style={styles.explanation}>
          <Text style={styles.explanationLabel}>NEMO EXPLAINS</Text>
          <Text style={styles.explanationText}>{explanation}</Text>
        </View>
      ) : null}
      {explanationError ? <Text accessibilityRole="alert" style={styles.inlineError}>{explanationError}</Text> : null}
      <View style={styles.insightActions}>
        <Pressable accessibilityRole="button" onPress={onAsk} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Ask Nemo</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: explaining }}
          disabled={explaining}
          onPress={onExplain}
          style={[styles.explainButton, explaining && styles.disabledButton]}
        >
          {explaining
            ? <ActivityIndicator color={theme.colors.background} size="small" />
            : <Text style={styles.explainButtonText}>{explanation ? "Explain again" : "Explain with AI"}</Text>}
        </Pressable>
      </View>
    </View>
  );
}

export default function InsightsScreen() {
  const { session, user } = useAuth();
  const [snapshot, setSnapshot] = useState<FinancialInsightsSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [budgetMessage, setBudgetMessage] = useState("");
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [explanationErrors, setExplanationErrors] = useState<Record<string, string>>({});
  const [explainingId, setExplainingId] = useState<string | null>(null);
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<BudgetCategory>("Overall");
  const [budgetAmount, setBudgetAmount] = useState("");
  const [budgetError, setBudgetError] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);
  const [removeCategory, setRemoveCategory] = useState<BudgetCategory | null>(null);
  const activeUserId = useRef<string | null>(user?.id ?? null);
  const previousUserId = useRef<string | null>(user?.id ?? null);
  activeUserId.current = user?.id ?? null;

  useEffect(() => {
    const nextUserId = user?.id ?? null;
    if (previousUserId.current === nextUserId) return;
    previousUserId.current = nextUserId;
    setSnapshot(null);
    setLoading(false);
    setError("");
    setBudgetMessage("");
    setExplanations({});
    setExplanationErrors({});
    setExplainingId(null);
    setSavingBudget(false);
    setRemoveCategory(null);
    setBudgetModalVisible(false);
  }, [user?.id]);

  const refresh = useCallback(async () => {
    if (!user || !session?.access_token) {
      setSnapshot(null);
      setError("");
      setLoading(false);
      return;
    }
    const requestUserId = user.id;
    setLoading(true);
    setError("");
    try {
      const result = await loadFinancialInsights(session.access_token);
      if (activeUserId.current !== requestUserId) return;
      setSnapshot(result);
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setSnapshot(null);
      setError(reason instanceof Error ? reason.message : "Your insights couldn't be loaded. Please retry.");
    } finally {
      if (activeUserId.current === requestUserId) setLoading(false);
    }
  }, [session?.access_token, user]);

  useFocusEffect(useCallback(() => {
    if (user) void refresh();
    return undefined;
  }, [refresh, user]));

  const maxDailySpend = useMemo(() => Math.max(
    0,
    ...((snapshot?.dailySpending ?? []).map((item) => item.amount ?? 0)),
  ), [snapshot]);

  function openBudgetEditor(category: BudgetCategory = "Overall") {
    const existing = snapshot?.budgets.find((budget) => budget.category === category);
    setSelectedCategory(category);
    setBudgetAmount(existing ? String(existing.budgetAmount) : "");
    setBudgetError("");
    setBudgetModalVisible(true);
  }

  async function handleSaveBudget() {
    const requestUserId = user?.id;
    if (!session?.access_token || !requestUserId) {
      setBudgetError("Sign in again before saving a budget.");
      return;
    }
    const normalized = budgetAmount.trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(normalized) || Number(normalized) <= 0 ||
        Number(normalized) > 999999999999.99) {
      setBudgetError("Enter a positive amount with up to 2 decimal places.");
      return;
    }
    setSavingBudget(true);
    setBudgetError("");
    try {
      await saveMonthlyBudget(session.access_token, {
        category: selectedCategory,
        amount: normalized,
        ...getCurrentBudgetPeriod(),
      });
      if (activeUserId.current !== requestUserId) return;
      setBudgetModalVisible(false);
      setBudgetMessage(`${selectedCategory} budget saved for this month.`);
      await refresh();
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setBudgetError(reason instanceof Error ? reason.message : "Your budget couldn't be saved. Please retry.");
    } finally {
      if (activeUserId.current === requestUserId) setSavingBudget(false);
    }
  }

  async function handleRemoveBudget(category: BudgetCategory) {
    const requestUserId = user?.id;
    if (!session?.access_token || !requestUserId) return;
    setBudgetMessage("");
    try {
      await removeMonthlyBudget(session.access_token, category, getCurrentBudgetPeriod());
      if (activeUserId.current !== requestUserId) return;
      setRemoveCategory(null);
      setBudgetMessage(`${category} budget removed for this month.`);
      await refresh();
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setError(reason instanceof Error ? reason.message : "Your budget couldn't be removed. Please retry.");
    }
  }

  async function handleExplain(insight: FinancialInsight) {
    const requestUserId = user?.id;
    if (!session?.access_token || !requestUserId) return;
    setExplainingId(insight.id);
    setExplanationErrors((current) => ({ ...current, [insight.id]: "" }));
    try {
      const explanation = await explainFinancialInsight(session.access_token, insight.id);
      if (activeUserId.current !== requestUserId) return;
      setExplanations((current) => ({ ...current, [insight.id]: explanation }));
    } catch (reason) {
      if (activeUserId.current !== requestUserId) return;
      setExplanationErrors((current) => ({
        ...current,
        [insight.id]: reason instanceof Error ? reason.message : "Nemo couldn't explain this insight. Please retry.",
      }));
    } finally {
      if (activeUserId.current === requestUserId) setExplainingId(null);
    }
  }

  function askNemo(insight: FinancialInsight) {
    const prompt = `Can you explain this insight using my recorded data: ${insight.title}?`;
    router.push({
      pathname: "/(tabs)/nemo",
      params: { prompt, promptKey: Date.now().toString(36) },
    });
  }

  const currentMonth = snapshot?.periods.currentMonthToDate;
  const previousMonth = snapshot?.periods.previousMonthComparable;

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>YOUR PATTERNS, CLEARLY</Text>
        <View style={styles.headingRow}>
          <View style={styles.headingCopy}>
            <Text style={styles.title}>Financial insights</Text>
            <Text style={styles.subtitle}>Patterns from the records you’ve saved.</Text>
          </View>
          <View style={styles.headingActions}>
            <NotificationBell />
            <Pressable accessibilityRole="button" onPress={() => void refresh()} disabled={loading} style={styles.refreshButton}>
              <Text style={styles.refreshText}>{loading ? "…" : "Refresh"}</Text>
            </Pressable>
          </View>
        </View>

        {!user ? (
          <View style={styles.notice}>
            <Text style={styles.noticeTitle}>Your insights are private</Text>
            <Text style={styles.noticeText}>Sign in to analyse your saved transactions and goals. Nothing is estimated to fill missing records.</Text>
            <Pressable accessibilityRole="button" onPress={() => router.push("/(auth)/login")} style={styles.primaryButton}>
              <Text style={styles.primaryButtonText}>Sign in</Text>
            </Pressable>
          </View>
        ) : null}

        {error ? (
          <View accessibilityRole="alert" style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => void refresh()} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}

        {user && loading && !snapshot ? (
          <Card style={styles.loadingCard}>
            <ActivityIndicator color={theme.colors.mint} />
            <Text style={styles.cardCaption}>Checking your saved records…</Text>
          </Card>
        ) : null}

        {snapshot ? (
          <>
            <View style={styles.dataNotice}>
              <Text style={styles.dataNoticeTitle}>Recorded data only</Text>
              <Text style={styles.dataNoticeText}>
                Amounts below come from saved transactions. Onboarding estimates are not treated as actual spending or budgets. Cash flow is not a bank balance.
              </Text>
            </View>
            {snapshot.dataAvailability.hasRecordedTransactions &&
              !snapshot.dataAvailability.hasTransactionsInAnalysisWindow ? (
                <View style={styles.warningNotice}>
                  <Text style={styles.warningText}>
                    No saved transactions fall within the recent analysis window. Older records are not included in daily, weekly, or monthly comparisons.
                  </Text>
                </View>
              ) : null}
            {snapshot.dataAvailability.transactionHistoryMayBeIncomplete ? (
              <View accessibilityRole="alert" style={styles.warningNotice}>
                <Text style={styles.warningText}>
                  Your recent transaction history reached the analysis limit. Figures are based on the records loaded and may be incomplete. Comparisons and under-target alerts are withheld; any shown reached/over-budget status is already supported by the recorded expenses loaded.
                </Text>
              </View>
            ) : null}
            {budgetMessage ? <Text style={styles.successText}>{budgetMessage}</Text> : null}

            {!snapshot.dataAvailability.hasRecordedTransactions ? (
              <Card style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>No recorded activity yet</Text>
                <Text style={styles.cardCaption}>Add real income or expense entries in Activity to unlock spending patterns. No demo figures are shown.</Text>
                <Pressable accessibilityRole="button" onPress={() => router.push("/(tabs)/activity")} style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Go to Activity</Text>
                </Pressable>
              </Card>
            ) : (
              <>
                <View style={styles.metricGrid}>
                  <Metric
                    label="TODAY · RECORDED"
                    value={snapshot.periods.today.expenseAmount === null ? "No entries" : formatMoney(snapshot.periods.today.expenseAmount)}
                    detail={dateRangeLabel(snapshot.periods.today.period)}
                  />
                  <Metric
                    label="LAST 7 DAYS · RECORDED"
                    value={snapshot.periods.lastSevenDays.expenseAmount === null ? "No entries" : formatMoney(snapshot.periods.lastSevenDays.expenseAmount)}
                    detail={dateRangeLabel(snapshot.periods.lastSevenDays.period)}
                  />
                  <Metric
                    label="MONTH TO DATE · RECORDED"
                    value={currentMonth?.expenseAmount == null ? "No entries" : formatMoney(currentMonth.expenseAmount)}
                    detail={currentMonth ? dateRangeLabel(currentMonth.period) : "Current calendar month"}
                  />
                  <Metric
                    label="AVERAGE DAILY · RECORDED"
                    value={snapshot.averageDailySpending === null ? "Not enough data" : formatMoney(snapshot.averageDailySpending)}
                    detail="Month-to-date expenses ÷ elapsed calendar days"
                    accent
                  />
                </View>

                <Card>
                  <SectionTitle title="Month-over-month spending" detail="Comparable month-to-date periods" />
                  <Text style={styles.periodLabel}>Current: {currentMonth ? dateRangeLabel(currentMonth.period) : "—"}</Text>
                  <PeriodBar
                    label="This month"
                    amount={currentMonth?.expenseAmount ?? null}
                    maximum={Math.max(currentMonth?.expenseAmount ?? 0, previousMonth?.expenseAmount ?? 0)}
                    accent
                  />
                  <Text style={styles.periodLabel}>Previous: {previousMonth ? dateRangeLabel(previousMonth.period) : "—"}</Text>
                  <PeriodBar
                    label="Previous month"
                    amount={previousMonth?.expenseAmount ?? null}
                    maximum={Math.max(currentMonth?.expenseAmount ?? 0, previousMonth?.expenseAmount ?? 0)}
                  />
                  <ComparisonSummary snapshot={snapshot} />
                </Card>

                <Card>
                  <SectionTitle title="Income, expenses & recorded cash flow" detail="Same month-to-date period" />
                  <View style={styles.compareRow}>
                    <MetricInline label="Income" amount={currentMonth?.incomeAmount ?? null} count={currentMonth?.incomeCount ?? 0} />
                    <MetricInline label="Expenses" amount={currentMonth?.expenseAmount ?? null} count={currentMonth?.expenseCount ?? 0} />
                  </View>
                  <View style={styles.cashFlow}>
                    <Text style={styles.factLabel}>Recorded net cash flow</Text>
                    <Text style={[
                      styles.cashFlowValue,
                      snapshot.incomeExpense.netCashFlow !== null &&
                        snapshot.incomeExpense.netCashFlow < 0 && styles.negative,
                    ]}>
                      {snapshot.incomeExpense.netCashFlow === null
                        ? "Insufficient records"
                        : formatMoney(snapshot.incomeExpense.netCashFlow)}
                    </Text>
                    <Text style={styles.cardCaption}>
                      {snapshot.incomeExpense.recordedSavingsRatePercent === null
                        ? "A recorded cash-flow rate needs both income and expense entries."
                        : `Recorded cash-flow rate: ${formatPercent(snapshot.incomeExpense.recordedSavingsRatePercent)}. This is not a verified savings balance.`}
                    </Text>
                  </View>
                </Card>

                <Card>
                  <SectionTitle title="Spending by category" detail="Recorded expenses this month" />
                  {snapshot.highestCategory ? (
                    <View style={styles.highestCategory}>
                      <Text style={styles.highestLabel}>HIGHEST SPENDING CATEGORY</Text>
                      <View style={styles.categoryHeadline}>
                        <Text style={styles.highestName}>{snapshot.highestCategory.category}</Text>
                        <Text style={styles.highestAmount}>{formatMoney(snapshot.highestCategory.amount)}</Text>
                      </View>
                      <Text style={styles.cardCaption}>
                        {formatPercent(snapshot.highestCategory.shareOfRecordedExpensesPercent)} of recorded expense entries this month.
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.cardCaption}>No expenses are recorded for this month yet.</Text>
                  )}
                  {snapshot.categoryBreakdown.map((item) => (
                    <View key={item.category} style={styles.categoryRow}>
                      <View style={styles.categoryHeadline}>
                        <Text style={styles.categoryName}>{item.category}</Text>
                        <Text style={styles.categoryAmount}>{formatMoney(item.amount)}</Text>
                      </View>
                      <ProgressBar value={item.shareOfRecordedExpensesPercent} />
                    </View>
                  ))}
                </Card>

                <Card>
                  <SectionTitle title="Daily spending" detail="Last seven calendar days · saved expenses only" />
                  <View style={styles.dailyChart}>
                    {snapshot.dailySpending.map((item) => {
                      const hasRecords = item.amount !== null;
                      const height = hasRecords && maxDailySpend > 0
                        ? Math.max(5, (item.amount! / maxDailySpend) * 84)
                        : 0;
                      return (
                        <View key={item.date} style={styles.dailyColumn}>
                          <Text numberOfLines={1} style={styles.dailyAmount}>
                            {item.amount === null ? "—" : formatMoney(item.amount)}
                          </Text>
                          <View style={styles.dailyBarTrack}>
                            <View style={[styles.dailyBar, { height }]} />
                          </View>
                          <Text style={styles.dailyDate}>
                            {new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", timeZone: "UTC" })
                              .format(new Date(`${item.date}T00:00:00Z`))}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                  <Text style={styles.chartNote}>A dash means no matching expense entry was saved for that date; it does not verify that no spending occurred.</Text>
                </Card>

                <Card>
                  <View style={styles.sectionWithAction}>
                    <SectionTitle title="Monthly budget usage" detail="Targets you set · current month only" />
                    <Pressable accessibilityRole="button" onPress={() => openBudgetEditor()} style={styles.textButton}>
                      <Text style={styles.textButtonLabel}>+ Set</Text>
                    </Pressable>
                  </View>
                  {!snapshot.budgets.length ? (
                    <View style={styles.emptyInline}>
                      <Text style={styles.emptyTitle}>No monthly budgets set</Text>
                      <Text style={styles.cardCaption}>Set an overall or category target. Your onboarding expense estimate will not be used as a budget.</Text>
                      <Pressable accessibilityRole="button" onPress={() => openBudgetEditor()} style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>Set a monthly target</Text>
                      </Pressable>
                    </View>
                  ) : snapshot.budgets.map((budget) => (
                    <View key={budget.id} style={styles.budgetRow}>
                      <View style={styles.categoryHeadline}>
                        <Text style={styles.categoryName}>{budget.category}</Text>
                        <Text style={styles.categoryAmount}>{formatMoney(budget.budgetAmount)} target</Text>
                      </View>
                      {budget.spentAmount === null ? (
                        <Text style={styles.cardCaption}>No recorded expenses to compare with this target yet.</Text>
                      ) : (
                        <>
                          <View style={styles.budgetSummary}>
                            <Text style={styles.budgetSpend}>{formatMoney(budget.spentAmount)} recorded</Text>
                            <Text style={[
                              styles.budgetStatus,
                              (budget.status === "over" || budget.status === "reached") && styles.negative,
                              budget.status === "approaching" && styles.approaching,
                            ]}>
                              {budget.status === "over" ? "Over budget" :
                                budget.status === "reached" ? "Target reached" :
                                  budget.status === "approaching" ? "Approaching" :
                                    budget.status === "unavailable" ? "History may be incomplete" : "On track"}
                            </Text>
                          </View>
                          {budget.utilizationPercent !== null ? (
                            <>
                              <ProgressBar value={budget.utilizationPercent} danger={budget.status === "over"} />
                              <Text style={styles.cardCaption}>
                                {snapshot.dataAvailability.transactionHistoryMayBeIncomplete
                                  ? `At least ${formatPercent(budget.utilizationPercent)} of this target from loaded records.`
                                  : `${formatPercent(budget.utilizationPercent)} of the monthly target.`}
                              </Text>
                            </>
                          ) : null}
                        </>
                      )}
                      <View style={styles.budgetActions}>
                        <Pressable accessibilityRole="button" onPress={() => openBudgetEditor(budget.category)} style={styles.smallAction}>
                          <Text style={styles.smallActionText}>Edit</Text>
                        </Pressable>
                        {removeCategory === budget.category ? (
                          <>
                            <Text style={styles.confirmText}>Remove target?</Text>
                            <Pressable accessibilityRole="button" onPress={() => void handleRemoveBudget(budget.category)} style={styles.smallAction}>
                              <Text style={styles.removeText}>Confirm</Text>
                            </Pressable>
                            <Pressable accessibilityRole="button" onPress={() => setRemoveCategory(null)} style={styles.smallAction}>
                              <Text style={styles.smallActionText}>Cancel</Text>
                            </Pressable>
                          </>
                        ) : (
                          <Pressable accessibilityRole="button" onPress={() => setRemoveCategory(budget.category)} style={styles.smallAction}>
                            <Text style={styles.removeText}>Remove</Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  ))}
                </Card>

                <Card>
                  <SectionTitle title="Possible recurring expenses" detail="Pattern matches, not confirmed subscriptions" />
                  {!snapshot.recurringCandidates.length ? (
                    <Text style={styles.cardCaption}>No repeat pattern met the matching rule yet. A candidate needs at least three dated expenses with similar descriptions, amounts, and intervals.</Text>
                  ) : snapshot.recurringCandidates.map((candidate, index) => (
                    <View key={`${candidate.category}-${candidate.firstSeen}-${index}`} style={styles.recurringRow}>
                      <View style={styles.categoryHeadline}>
                        <Text style={styles.categoryName}>{candidate.label}</Text>
                        <Text style={styles.recurringTag}>{candidate.possibleSubscription ? "POSSIBLE SUBSCRIPTION" : `POSSIBLE ${candidate.frequency.toUpperCase()} REPEAT`}</Text>
                      </View>
                      <Text style={styles.cardCaption}>
                        {candidate.category} · typical saved amount {formatMoney(candidate.typicalAmount)} · {candidate.occurrenceCount} entries
                      </Text>
                      <Text style={styles.periodLabel}>
                        Matched dates: {formatTransactionDate(candidate.firstSeen)} – {formatTransactionDate(candidate.lastSeen)}
                      </Text>
                    </View>
                  ))}
                </Card>

                <Card>
                  <SectionTitle title="Savings goals" detail="Progress uses amounts you entered" />
                  {!snapshot.savingsGoals.length ? (
                    <Text style={styles.cardCaption}>No savings goals are available yet. You can create one from Home.</Text>
                  ) : snapshot.savingsGoals.map((goal, index) => (
                    <View key={`${goal.title}-${index}`} style={styles.goalRow}>
                      <View style={styles.categoryHeadline}>
                        <Text style={styles.categoryName}>{goal.title}</Text>
                        <Text style={styles.categoryAmount}>{formatPercent(goal.progressPercent)}</Text>
                      </View>
                      <ProgressBar value={goal.progressPercent} />
                      <Text style={styles.cardCaption}>{formatMoney(goal.currentAmount)} entered of {formatMoney(goal.targetAmount)} target</Text>
                    </View>
                  ))}
                </Card>

                <Card>
                  <SectionTitle title="Personalised recommendations" detail="Deterministic rules · figures shown with their evidence" />
                  {!snapshot.recommendations.length ? (
                    <Text style={styles.cardCaption}>
                      {snapshot.monthOverMonth.status === "insufficient_comparison_data"
                        ? "More recorded history is needed for comparisons. Budget and goal insights will appear when there is supporting data."
                        : "No recommendation rule is supported by your current records. Add more activity or set a monthly target to unlock additional insights."}
                    </Text>
                  ) : snapshot.recommendations.map((insight) => (
                    <InsightCard
                      key={insight.id}
                      insight={insight}
                      onAsk={() => askNemo(insight)}
                      onExplain={() => void handleExplain(insight)}
                      explanation={explanations[insight.id]}
                      explanationError={explanationErrors[insight.id]}
                      explaining={explainingId === insight.id}
                    />
                  ))}
                  <Text style={styles.disclosure}>
                    AI explanations receive only the selected backend-calculated insight and its supporting aggregate facts. They do not receive transaction descriptions.
                  </Text>
                </Card>
              </>
            )}
          </>
        ) : null}
        <Text style={styles.footer}>Nemo analyses saved records only. It does not connect to your bank or verify account balances.</Text>
      </ScrollView>

      <Modal
        visible={budgetModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setBudgetModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close budget editor"
            onPress={() => setBudgetModalVisible(false)}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Set a monthly target</Text>
            <Text style={styles.modalCaption}>This user-entered target applies to the current month only. It is separate from onboarding estimates.</Text>
            <Text style={styles.modalLabel}>CATEGORY</Text>
            <View style={styles.categoryChoices}>
              {budgetCategories.map((category) => (
                <Pressable
                  key={category}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selectedCategory === category }}
                  onPress={() => {
                    setSelectedCategory(category);
                    setBudgetAmount(String(snapshot?.budgets.find((budget) => budget.category === category)?.budgetAmount ?? ""));
                    setBudgetError("");
                  }}
                  style={[styles.categoryChoice, selectedCategory === category && styles.categoryChoiceActive]}
                >
                  <Text style={[
                    styles.categoryChoiceText,
                    selectedCategory === category && styles.categoryChoiceTextActive,
                  ]}>{category}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.modalLabel}>MONTHLY AMOUNT · INR</Text>
            <TextInput
              accessibilityLabel="Monthly budget amount"
              keyboardType="decimal-pad"
              maxLength={15}
              onChangeText={(value) => {
                setBudgetAmount(value);
                setBudgetError("");
              }}
              placeholder="Monthly amount"
              placeholderTextColor={theme.colors.subtle}
              selectionColor={theme.colors.mint}
              style={styles.budgetInput}
              value={budgetAmount}
            />
            {budgetError ? <Text accessibilityRole="alert" style={styles.inlineError}>{budgetError}</Text> : null}
            <View style={styles.modalActions}>
              <Pressable accessibilityRole="button" onPress={() => setBudgetModalVisible(false)} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: savingBudget }}
                disabled={savingBudget}
                onPress={() => void handleSaveBudget()}
                style={[styles.primaryButton, savingBudget && styles.disabledButton]}
              >
                {savingBudget
                  ? <ActivityIndicator color={theme.colors.background} />
                  : <Text style={styles.primaryButtonText}>Save target</Text>}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function PeriodBar({
  label,
  amount,
  maximum,
  accent = false,
}: {
  label: string;
  amount: number | null;
  maximum: number;
  accent?: boolean;
}) {
  const width = amount === null || maximum <= 0 ? "0%" : `${Math.max(4, Math.min(100, amount / maximum * 100))}%`;
  return (
    <View style={styles.periodRow}>
      <Text style={styles.periodName}>{label}</Text>
      <View style={styles.periodTrack}>
        <View style={[styles.periodFill, accent && styles.periodFillAccent, { width }]} />
      </View>
      <Text style={styles.periodAmount}>{amount === null ? "No entries" : formatMoney(amount)}</Text>
    </View>
  );
}

function ComparisonSummary({ snapshot }: { snapshot: FinancialInsightsSnapshot }) {
  const { status, changeAmount, changePercent } = snapshot.monthOverMonth;
  let text = "A month-to-month comparison needs recorded expenses in both matching periods.";
  if (status === "available" && changeAmount !== null && changePercent !== null) {
    text = changeAmount > 0
      ? `Recorded expenses are up ${formatMoney(changeAmount)} (${formatPercent(changePercent)}) versus the comparable previous-month period.`
      : changeAmount < 0
        ? `Recorded expenses are down ${formatMoney(Math.abs(changeAmount))} (${formatPercent(Math.abs(changePercent))}) versus the comparable previous-month period.`
        : "Recorded expenses are unchanged versus the comparable previous-month period.";
  } else if (status === "insufficient_current_data") {
    text = "No expense entries are recorded for the current month-to-date period.";
  } else if (status === "incomplete_history") {
    text = "The loaded transaction history may be incomplete, so a change is not reported.";
  }
  return <Text style={styles.comparisonText}>{text}</Text>;
}

function MetricInline({ label, amount, count }: { label: string; amount: number | null; count: number }) {
  return (
    <View style={styles.metricInline}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.metricInlineValue}>{amount === null ? "No entries" : formatMoney(amount)}</Text>
      <Text style={styles.cardCaption}>{count} recorded {count === 1 ? "entry" : "entries"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { padding: 18, paddingTop: 22, paddingBottom: 38, maxWidth: 760, alignSelf: "center", width: "100%" },
  eyebrow: { color: theme.colors.mintText, fontSize: 10, letterSpacing: 1.8, fontWeight: "800" },
  headingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginTop: 7, marginBottom: 15 },
  headingCopy: { flex: 1 },
  headingActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: theme.colors.text, fontSize: 27, fontWeight: "800" },
  subtitle: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  refreshButton: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, paddingVertical: 9, paddingHorizontal: 13 },
  refreshText: { color: theme.colors.mint, fontSize: 11, fontWeight: "800" },
  notice: { backgroundColor: "#102A35", borderRadius: 17, padding: 16, marginBottom: 14 },
  noticeTitle: { color: theme.colors.mint, fontSize: 15, fontWeight: "800" },
  noticeText: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  primaryButton: { minHeight: 42, borderRadius: 12, paddingHorizontal: 15, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.mint, marginTop: 12 },
  primaryButtonText: { color: theme.colors.background, fontSize: 12, fontWeight: "800" },
  errorBanner: { backgroundColor: theme.colors.dangerBackground, borderWidth: 1, borderColor: "#67434A", borderRadius: 14, padding: 13, marginBottom: 12 },
  errorText: { color: theme.colors.danger, fontSize: 12, lineHeight: 18 },
  retryButton: { alignSelf: "flex-start", marginTop: 8, paddingVertical: 5, paddingHorizontal: 8 },
  retryText: { color: theme.colors.mint, fontSize: 11, fontWeight: "800" },
  card: { backgroundColor: theme.colors.panel, borderRadius: 18, padding: 15, marginTop: 11 },
  loadingCard: { alignItems: "center", paddingVertical: 28 },
  cardCaption: { color: theme.colors.muted, fontSize: 11, lineHeight: 17, marginTop: 5 },
  sectionHeading: { marginBottom: 11, flex: 1 },
  sectionTitle: { color: theme.colors.text, fontSize: 15, lineHeight: 20, fontWeight: "800" },
  sectionDetail: { color: theme.colors.subtle, fontSize: 10, lineHeight: 15, marginTop: 3 },
  dataNotice: { backgroundColor: "#0D2731", borderLeftWidth: 3, borderLeftColor: theme.colors.mint, borderRadius: 10, padding: 12, marginBottom: 9 },
  dataNoticeTitle: { color: theme.colors.mint, fontSize: 11, fontWeight: "800" },
  dataNoticeText: { color: theme.colors.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  warningNotice: { backgroundColor: "#352F23", borderRadius: 12, padding: 12, marginBottom: 8 },
  warningText: { color: "#F2D18B", fontSize: 10, lineHeight: 16 },
  successText: { color: theme.colors.mint, fontSize: 11, lineHeight: 17, marginVertical: 5 },
  emptyCard: { alignItems: "flex-start" },
  emptyInline: { alignItems: "flex-start", paddingVertical: 6 },
  emptyTitle: { color: theme.colors.text, fontSize: 14, fontWeight: "800" },
  secondaryButton: { alignSelf: "flex-start", borderWidth: 1, borderColor: theme.colors.border, borderRadius: 11, paddingVertical: 9, paddingHorizontal: 12, marginTop: 10 },
  secondaryButtonText: { color: theme.colors.mint, fontSize: 11, fontWeight: "800" },
  metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  metric: { backgroundColor: theme.colors.panel, borderRadius: 15, padding: 12, width: "48%", flexGrow: 1, minHeight: 98 },
  metricAccent: { backgroundColor: "#153B46" },
  metricLabel: { color: theme.colors.muted, fontSize: 8, lineHeight: 12, letterSpacing: 0.6, fontWeight: "800" },
  metricValue: { color: theme.colors.text, fontSize: 16, fontWeight: "800", marginTop: 9 },
  metricDetail: { color: theme.colors.subtle, fontSize: 9, lineHeight: 13, marginTop: 4 },
  periodLabel: { color: theme.colors.subtle, fontSize: 9, lineHeight: 14, marginTop: 5 },
  periodRow: { marginTop: 8 },
  periodName: { color: theme.colors.muted, fontSize: 10, fontWeight: "700" },
  periodTrack: { height: 7, borderRadius: 4, backgroundColor: "#203541", overflow: "hidden", marginTop: 5 },
  periodFill: { height: "100%", borderRadius: 4, backgroundColor: "#789099" },
  periodFillAccent: { backgroundColor: theme.colors.mint },
  periodAmount: { color: theme.colors.text, fontSize: 10, fontWeight: "700", marginTop: 4 },
  comparisonText: { color: theme.colors.muted, fontSize: 11, lineHeight: 17, marginTop: 11 },
  compareRow: { flexDirection: "row", gap: 10 },
  metricInline: { flex: 1, backgroundColor: "#0B1C28", borderRadius: 12, padding: 11 },
  factLabel: { color: theme.colors.subtle, fontSize: 10, lineHeight: 14 },
  metricInlineValue: { color: theme.colors.text, fontSize: 15, fontWeight: "800", marginTop: 5 },
  cashFlow: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border, marginTop: 12, paddingTop: 10 },
  cashFlowValue: { color: theme.colors.mint, fontSize: 20, fontWeight: "800", marginTop: 5 },
  negative: { color: theme.colors.danger },
  highestCategory: { backgroundColor: "#0B1C28", borderRadius: 13, padding: 12, marginBottom: 12 },
  highestLabel: { color: theme.colors.mintText, fontSize: 8, letterSpacing: 1, fontWeight: "800" },
  categoryHeadline: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  highestName: { color: theme.colors.text, fontSize: 17, fontWeight: "800" },
  highestAmount: { color: theme.colors.mint, fontSize: 15, fontWeight: "800" },
  categoryRow: { marginTop: 10 },
  categoryName: { color: theme.colors.text, fontSize: 11, fontWeight: "700", flexShrink: 1 },
  categoryAmount: { color: theme.colors.muted, fontSize: 10, fontWeight: "700" },
  progressTrack: { height: 6, borderRadius: 4, backgroundColor: "#203541", overflow: "hidden", marginTop: 6 },
  progressFill: { height: "100%", borderRadius: 4, backgroundColor: theme.colors.mint },
  progressDanger: { backgroundColor: theme.colors.danger },
  dailyChart: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 4, minHeight: 122, marginTop: 4 },
  dailyColumn: { flex: 1, alignItems: "center", minWidth: 0 },
  dailyAmount: { color: theme.colors.muted, fontSize: 7, height: 18, maxWidth: "100%", textAlign: "center" },
  dailyBarTrack: { height: 84, width: "72%", borderRadius: 5, backgroundColor: "#203541", justifyContent: "flex-end", overflow: "hidden" },
  dailyBar: { width: "100%", minHeight: 0, borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: theme.colors.mint },
  dailyDate: { color: theme.colors.subtle, fontSize: 8, marginTop: 5 },
  chartNote: { color: theme.colors.subtle, fontSize: 9, lineHeight: 14, marginTop: 10 },
  sectionWithAction: { flexDirection: "row", alignItems: "center", gap: 8 },
  textButton: { padding: 5, marginTop: -7 },
  textButtonLabel: { color: theme.colors.mint, fontSize: 11, fontWeight: "800" },
  budgetRow: { paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
  budgetSummary: { flexDirection: "row", justifyContent: "space-between", gap: 8, marginTop: 7 },
  budgetSpend: { color: theme.colors.muted, fontSize: 10, fontWeight: "700" },
  budgetStatus: { color: theme.colors.mintText, fontSize: 9, fontWeight: "800" },
  approaching: { color: "#F2D18B" },
  budgetActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 5 },
  smallAction: { paddingVertical: 5, paddingHorizontal: 7 },
  smallActionText: { color: theme.colors.mint, fontSize: 10, fontWeight: "800" },
  removeText: { color: theme.colors.danger, fontSize: 10, fontWeight: "800" },
  confirmText: { color: theme.colors.muted, fontSize: 9 },
  recurringRow: { paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
  recurringTag: { color: theme.colors.mintText, fontSize: 7, fontWeight: "800", textAlign: "right", flexShrink: 1 },
  goalRow: { paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border },
  insightCard: { backgroundColor: "#0B1C28", borderRadius: 14, padding: 12, marginTop: 10 },
  insightTopline: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  insightKind: { color: theme.colors.mintText, fontSize: 8, letterSpacing: 0.8, fontWeight: "800" },
  priority: { color: theme.colors.subtle, fontSize: 7, letterSpacing: 0.4, fontWeight: "800" },
  priorityHigh: { color: theme.colors.danger },
  priorityMedium: { color: "#F2D18B" },
  insightTitle: { color: theme.colors.text, fontSize: 13, lineHeight: 18, fontWeight: "800", marginTop: 7 },
  insightSummary: { color: theme.colors.muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  evidence: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border, marginTop: 9, paddingTop: 6 },
  factRow: { flexDirection: "row", justifyContent: "space-between", gap: 10, paddingVertical: 4 },
  factValue: { color: theme.colors.text, fontSize: 10, fontWeight: "700", textAlign: "right", flexShrink: 1 },
  whyLabel: { color: theme.colors.mintText, fontSize: 8, letterSpacing: 0.8, fontWeight: "800", marginTop: 9 },
  whyText: { color: theme.colors.subtle, fontSize: 9, lineHeight: 14, marginTop: 3 },
  insightActions: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  explainButton: { minHeight: 36, borderRadius: 10, paddingHorizontal: 11, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.mint, marginTop: 9 },
  explainButtonText: { color: theme.colors.background, fontSize: 10, fontWeight: "800" },
  disabledButton: { opacity: 0.6 },
  explanation: { backgroundColor: "#102A35", borderRadius: 10, padding: 9, marginTop: 9 },
  explanationLabel: { color: theme.colors.mintText, fontSize: 8, letterSpacing: 0.8, fontWeight: "800" },
  explanationText: { color: theme.colors.text, fontSize: 10, lineHeight: 15, marginTop: 4 },
  inlineError: { color: theme.colors.danger, fontSize: 10, lineHeight: 15, marginTop: 5 },
  disclosure: { color: theme.colors.subtle, fontSize: 9, lineHeight: 14, marginTop: 12 },
  footer: { color: theme.colors.subtle, fontSize: 9, lineHeight: 14, textAlign: "center", marginTop: 17 },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", padding: 12, backgroundColor: "rgba(0,0,0,0.65)" },
  modalCard: { width: "100%", maxWidth: 520, alignSelf: "center", backgroundColor: theme.colors.panel, borderRadius: 20, padding: 18, maxHeight: "92%" },
  modalTitle: { color: theme.colors.text, fontSize: 19, fontWeight: "800" },
  modalCaption: { color: theme.colors.muted, fontSize: 11, lineHeight: 17, marginTop: 5 },
  modalLabel: { color: theme.colors.mintText, fontSize: 9, letterSpacing: 1, fontWeight: "800", marginTop: 15, marginBottom: 7 },
  categoryChoices: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
  categoryChoice: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 18, paddingVertical: 7, paddingHorizontal: 9 },
  categoryChoiceActive: { backgroundColor: theme.colors.mint, borderColor: theme.colors.mint },
  categoryChoiceText: { color: theme.colors.muted, fontSize: 9, fontWeight: "700" },
  categoryChoiceTextActive: { color: theme.colors.background },
  budgetInput: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 12, backgroundColor: "#0B1C28", color: theme.colors.text, fontSize: 15, paddingVertical: 11, paddingHorizontal: 12 },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 8, marginTop: 10 },
});
