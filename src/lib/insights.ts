import { expenseCategories, type ExpenseCategory } from "../types/transaction.ts";
import { getMobileApiBaseUrl } from "./apiBaseUrl.ts";

export type BudgetCategory = "Overall" | ExpenseCategory;
export type BudgetPeriod = { year: number; month: number };
export type MonthlyBudgetStatus =
  | "no_expenses"
  | "on_track"
  | "approaching"
  | "reached"
  | "over"
  | "history_incomplete";
export type MonthlyBudgetRecord = {
  id: string;
  category: BudgetCategory;
  amount: number;
  spentAmount: number;
  expenseCount: number;
  remainingAmount: number;
  utilizationPercent: number;
  status: MonthlyBudgetStatus;
  updatedAt: string;
};
export type MonthlyBudgetOverview = BudgetPeriod & {
  historyComplete: boolean;
  budgets: MonthlyBudgetRecord[];
};
export type InsightDateRange = { from: string; to: string };
export type InsightFact = {
  label: string;
  value: string | number;
  format?: "currency" | "percent" | "count" | "text";
};
export type FinancialInsight = {
  id: string;
  kind: "trend" | "budget" | "opportunity" | "recurring" | "goal";
  priority: "high" | "medium" | "low";
  title: string;
  summary: string;
  reason: string;
  period: InsightDateRange | null;
  facts: InsightFact[];
};
export type PeriodSummary = {
  period: InsightDateRange;
  expenseAmount: number | null;
  expenseCount: number;
  incomeAmount: number | null;
  incomeCount: number;
};
export type BudgetUtilization = {
  id: string;
  category: BudgetCategory;
  budgetAmount: number;
  spentAmount: number | null;
  expenseCount: number;
  utilizationPercent: number | null;
  status: "unavailable" | "on_track" | "approaching" | "reached" | "over";
  updatedAt: string;
};
export type RecurringCandidate = {
  label: string;
  category: string;
  typicalAmount: number;
  frequency: "weekly" | "biweekly" | "monthly";
  occurrenceCount: number;
  firstSeen: string;
  lastSeen: string;
  possibleSubscription: boolean;
};
export type SavingsGoalProgress = {
  title: string;
  targetAmount: number;
  currentAmount: number;
  progressPercent: number;
  targetDate: string | null;
};
export type FinancialInsightsSnapshot = {
  asOf: string;
  currency: "INR";
  periods: {
    today: PeriodSummary;
    lastSevenDays: PeriodSummary;
    previousSevenDays: PeriodSummary;
    currentMonthToDate: PeriodSummary;
    previousMonthComparable: PeriodSummary;
  };
  monthOverMonth: {
    status: "available" | "insufficient_current_data" | "insufficient_comparison_data" | "incomplete_history";
    changeAmount: number | null;
    changePercent: number | null;
  };
  averageDailySpending: number | null;
  incomeExpense: {
    netCashFlow: number | null;
    recordedSavingsRatePercent: number | null;
    status: "available" | "insufficient_income" | "insufficient_expenses" | "incomplete_history";
  };
  categoryBreakdown: Array<{
    category: string;
    amount: number;
    shareOfRecordedExpensesPercent: number;
  }>;
  highestCategory: {
    category: string;
    amount: number;
    shareOfRecordedExpensesPercent: number;
  } | null;
  dailySpending: Array<{ date: string; amount: number | null }>;
  budgets: BudgetUtilization[];
  recurringCandidates: RecurringCandidate[];
  savingsGoals: SavingsGoalProgress[];
  recommendations: FinancialInsight[];
  dataAvailability: {
    hasRecordedTransactions: boolean;
    hasTransactionsInAnalysisWindow: boolean;
    hasCurrentMonthExpenses: boolean;
    hasCurrentMonthIncome: boolean;
    transactionHistoryMayBeIncomplete: boolean;
  };
};

export class InsightsApiError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.name = "InsightsApiError";
    this.status = status;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNumberOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === "number" && Number.isFinite(value));
}

function isStringOrNumber(value: unknown): value is string | number {
  return typeof value === "string" || (typeof value === "number" && Number.isFinite(value));
}

function isDateRange(value: unknown): value is InsightDateRange {
  return isRecord(value) && typeof value.from === "string" && typeof value.to === "string";
}

function isPeriodSummary(value: unknown): value is PeriodSummary {
  return isRecord(value) &&
    isDateRange(value.period) &&
    isNumberOrNull(value.expenseAmount) &&
    typeof value.expenseCount === "number" &&
    Number.isInteger(value.expenseCount) &&
    isNumberOrNull(value.incomeAmount) &&
    typeof value.incomeCount === "number" &&
    Number.isInteger(value.incomeCount);
}

function isFact(value: unknown): value is InsightFact {
  if (!isRecord(value) || typeof value.label !== "string" || !isStringOrNumber(value.value)) return false;
  return value.format === undefined ||
    value.format === "currency" ||
    value.format === "percent" ||
    value.format === "count" ||
    value.format === "text";
}

function isInsight(value: unknown): value is FinancialInsight {
  return isRecord(value) &&
    typeof value.id === "string" &&
    ["trend", "budget", "opportunity", "recurring", "goal"].includes(String(value.kind)) &&
    ["high", "medium", "low"].includes(String(value.priority)) &&
    typeof value.title === "string" &&
    typeof value.summary === "string" &&
    typeof value.reason === "string" &&
    (value.period === null || isDateRange(value.period)) &&
    Array.isArray(value.facts) &&
    value.facts.every(isFact);
}

function isBudget(value: unknown): value is BudgetUtilization {
  return isRecord(value) &&
    typeof value.id === "string" &&
    (value.category === "Overall" ||
      (typeof value.category === "string" && (expenseCategories as readonly string[]).includes(value.category))) &&
    typeof value.budgetAmount === "number" &&
    isNumberOrNull(value.spentAmount) &&
    typeof value.expenseCount === "number" &&
    isNumberOrNull(value.utilizationPercent) &&
    ["unavailable", "on_track", "approaching", "reached", "over"].includes(String(value.status)) &&
    typeof value.updatedAt === "string";
}

function isMonthlyBudgetRecord(value: unknown): value is MonthlyBudgetRecord {
  return isRecord(value) &&
    typeof value.id === "string" &&
    (value.category === "Overall" ||
      (typeof value.category === "string" && (expenseCategories as readonly string[]).includes(value.category))) &&
    typeof value.amount === "number" &&
    Number.isFinite(value.amount) &&
    value.amount > 0 &&
    typeof value.spentAmount === "number" &&
    Number.isFinite(value.spentAmount) &&
    value.spentAmount >= 0 &&
    typeof value.expenseCount === "number" &&
    Number.isInteger(value.expenseCount) &&
    value.expenseCount >= 0 &&
    typeof value.remainingAmount === "number" &&
    Number.isFinite(value.remainingAmount) &&
    typeof value.utilizationPercent === "number" &&
    Number.isFinite(value.utilizationPercent) &&
    ["no_expenses", "on_track", "approaching", "reached", "over", "history_incomplete"].includes(String(value.status)) &&
    typeof value.updatedAt === "string";
}

function isMonthlyBudgetOverview(value: unknown): value is MonthlyBudgetOverview {
  return isRecord(value) &&
    typeof value.year === "number" &&
    Number.isInteger(value.year) &&
    typeof value.month === "number" &&
    Number.isInteger(value.month) &&
    value.month >= 1 &&
    value.month <= 12 &&
    typeof value.historyComplete === "boolean" &&
    Array.isArray(value.budgets) &&
    value.budgets.every(isMonthlyBudgetRecord);
}

function isSnapshot(value: unknown): value is FinancialInsightsSnapshot {
  if (!isRecord(value) || typeof value.asOf !== "string" || value.currency !== "INR") return false;
  if (!isRecord(value.periods) ||
      !isPeriodSummary(value.periods.today) ||
      !isPeriodSummary(value.periods.lastSevenDays) ||
      !isPeriodSummary(value.periods.previousSevenDays) ||
      !isPeriodSummary(value.periods.currentMonthToDate) ||
      !isPeriodSummary(value.periods.previousMonthComparable)) return false;
  if (!isRecord(value.monthOverMonth) ||
      !["available", "insufficient_current_data", "insufficient_comparison_data", "incomplete_history"].includes(String(value.monthOverMonth.status)) ||
      !isNumberOrNull(value.monthOverMonth.changeAmount) ||
      !isNumberOrNull(value.monthOverMonth.changePercent) ||
      !isNumberOrNull(value.averageDailySpending)) return false;
  if (!isRecord(value.incomeExpense) ||
      !isNumberOrNull(value.incomeExpense.netCashFlow) ||
      !isNumberOrNull(value.incomeExpense.recordedSavingsRatePercent) ||
      !["available", "insufficient_income", "insufficient_expenses", "incomplete_history"].includes(String(value.incomeExpense.status))) return false;
  if (!Array.isArray(value.categoryBreakdown) || !value.categoryBreakdown.every((entry) =>
    isRecord(entry) &&
    typeof entry.category === "string" &&
    typeof entry.amount === "number" &&
    typeof entry.shareOfRecordedExpensesPercent === "number",
  )) return false;
  if (value.highestCategory !== null &&
      (!isRecord(value.highestCategory) ||
        typeof value.highestCategory.category !== "string" ||
        typeof value.highestCategory.amount !== "number" ||
        typeof value.highestCategory.shareOfRecordedExpensesPercent !== "number")) return false;
  if (!Array.isArray(value.dailySpending) || !value.dailySpending.every((entry) =>
    isRecord(entry) && typeof entry.date === "string" && isNumberOrNull(entry.amount),
  )) return false;
  if (!Array.isArray(value.budgets) || !value.budgets.every(isBudget)) return false;
  if (!Array.isArray(value.recurringCandidates) || !value.recurringCandidates.every((entry) =>
    isRecord(entry) &&
    typeof entry.label === "string" &&
    typeof entry.category === "string" &&
    typeof entry.typicalAmount === "number" &&
    ["weekly", "biweekly", "monthly"].includes(String(entry.frequency)) &&
    typeof entry.occurrenceCount === "number" &&
    typeof entry.firstSeen === "string" &&
    typeof entry.lastSeen === "string" &&
    typeof entry.possibleSubscription === "boolean",
  )) return false;
  if (!Array.isArray(value.savingsGoals) || !value.savingsGoals.every((entry) =>
    isRecord(entry) &&
    typeof entry.title === "string" &&
    typeof entry.targetAmount === "number" &&
    typeof entry.currentAmount === "number" &&
    typeof entry.progressPercent === "number" &&
    (entry.targetDate === null || typeof entry.targetDate === "string"),
  )) return false;
  if (!Array.isArray(value.recommendations) || !value.recommendations.every(isInsight)) return false;
  return isRecord(value.dataAvailability) &&
    typeof value.dataAvailability.hasRecordedTransactions === "boolean" &&
    typeof value.dataAvailability.hasTransactionsInAnalysisWindow === "boolean" &&
    typeof value.dataAvailability.hasCurrentMonthExpenses === "boolean" &&
    typeof value.dataAvailability.hasCurrentMonthIncome === "boolean" &&
    typeof value.dataAvailability.transactionHistoryMayBeIncomplete === "boolean";
}

function apiUrl() {
  const isDevelopment = process.env.NODE_ENV === "development";
  try {
    return getMobileApiBaseUrl(process.env.EXPO_PUBLIC_API_URL, isDevelopment);
  } catch (error) {
    throw new InsightsApiError(
      error instanceof Error ? error.message : "The insights API URL is not configured.",
      null,
    );
  }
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

function httpErrorCategory(status: number) {
  if (status === 401 || status === 403) return "authentication_error";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "server_error";
  if (status >= 400) return "client_error";
  return "none";
}

export function getInsightsTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function getCurrentBudgetPeriod(): BudgetPeriod {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

async function request(
  path: string,
  accessToken: string,
  init?: RequestInit,
  timeoutMilliseconds = 45_000,
) {
  const method = init?.method ?? "GET";
  const route = `/api/insights${path.split("?")[0]}`;
  let url: string;
  try {
    url = `${apiUrl()}/api/insights${path}`;
  } catch (error) {
    console.warn("[nemo-insights] request not sent", {
      method,
      route,
      errorCategory: "configuration_error",
    });
    throw error;
  }
  const authorizationHeaderPresent = Boolean(accessToken);
  console.info("[nemo-insights] request started", {
    method,
    route,
    url: diagnosticUrl(url),
    authorizationHeaderPresent,
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMilliseconds);
  try {
    let response: Response;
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
      const errorCategory = controller.signal.aborted ? "timeout" : "network_error";
      console.warn("[nemo-insights] request failed before an HTTP response", {
        method,
        route,
        url: diagnosticUrl(url),
        authorizationHeaderPresent,
        responseReceived: false,
        errorCategory,
      });
      throw new InsightsApiError(
        controller.signal.aborted
          ? "Loading insights took too long. Retry when you're ready."
          : "Nemo couldn't reach the insights service. Check your connection and retry.",
        null,
      );
    }

    console.info("[nemo-insights] response received", {
      method,
      route,
      url: diagnosticUrl(url),
      status: response.status,
      errorCategory: httpErrorCategory(response.status),
    });
    if (response.status === 204) return { response, payload: null as unknown };
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      console.warn("[nemo-insights] response could not be parsed", {
        method,
        route,
        status: response.status,
        errorCategory: "invalid_response",
      });
      throw new InsightsApiError("The insights service returned an unreadable response.", response.status);
    }
    if (!response.ok) {
      const message = isRecord(payload) && typeof payload.error === "string"
        ? payload.error
        : "Nemo couldn't complete that request. Please retry.";
      throw new InsightsApiError(message, response.status);
    }
    return { response, payload };
  } finally {
    clearTimeout(timeout);
  }
}

export async function loadFinancialInsights(accessToken: string) {
  const timeZone = encodeURIComponent(getInsightsTimeZone());
  const { payload } = await request(`/?timeZone=${timeZone}`, accessToken);
  if (!isSnapshot(payload)) {
    console.warn("[nemo-insights] response validation failed", {
      method: "GET",
      route: "/api/insights/",
      errorCategory: "invalid_payload",
    });
    throw new InsightsApiError("Nemo returned incomplete insight data. Refresh and retry.", null);
  }
  return payload;
}

export async function loadMonthlyBudgets(accessToken: string, period: BudgetPeriod) {
  const { payload } = await request(
    `/budgets?year=${period.year}&month=${period.month}`,
    accessToken,
  );
  if (!isMonthlyBudgetOverview(payload) ||
      payload.year !== period.year ||
      payload.month !== period.month) {
    throw new InsightsApiError("Nemo returned incomplete monthly budget data. Refresh and retry.", null);
  }
  return payload;
}

export async function saveMonthlyBudget(
  accessToken: string,
  input: { category: BudgetCategory; amount: string } & BudgetPeriod,
) {
  const { payload } = await request("/budgets", accessToken, {
    method: "PUT",
    body: JSON.stringify(input),
  });
  if (
    !isRecord(payload) ||
    !isRecord(payload.budget) ||
    typeof payload.budget.id !== "string" ||
    typeof payload.budget.category !== "string" ||
    typeof payload.budget.amount !== "number" ||
    typeof payload.budget.updatedAt !== "string"
  ) {
    throw new InsightsApiError("Nemo couldn't confirm that budget was saved. Refresh and check.", null);
  }
  return payload.budget;
}

export async function removeMonthlyBudget(
  accessToken: string,
  category: BudgetCategory,
  period: BudgetPeriod = getCurrentBudgetPeriod(),
) {
  const { response } = await request(
    `/budgets/${encodeURIComponent(category)}?year=${period.year}&month=${period.month}`,
    accessToken,
    {
      method: "DELETE",
    },
  );
  if (response.status !== 204) {
    throw new InsightsApiError("Nemo couldn't confirm that budget was removed. Refresh and check.", response.status);
  }
}

export async function explainFinancialInsight(accessToken: string, insightId: string) {
  const { payload } = await request("/explanations", accessToken, {
    method: "POST",
    body: JSON.stringify({ insightId, timeZone: getInsightsTimeZone() }),
  }, 90_000);
  if (
    !isRecord(payload) ||
    payload.insightId !== insightId ||
    typeof payload.explanation !== "string" ||
    !payload.explanation.trim()
  ) {
    throw new InsightsApiError("Nemo returned an incomplete explanation. Please retry.", null);
  }
  return payload.explanation;
}
