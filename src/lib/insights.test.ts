import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  explainFinancialInsight,
  InsightsApiError,
  loadFinancialInsights,
  loadMonthlyBudgets,
  removeMonthlyBudget,
  saveMonthlyBudget,
  type FinancialInsightsSnapshot,
} from "./insights.ts";

const period = { from: "2026-12-01", to: "2026-12-16" };
const summary = {
  period,
  expenseAmount: null,
  expenseCount: 0,
  incomeAmount: null,
  incomeCount: 0,
};
const emptySnapshot: FinancialInsightsSnapshot = {
  asOf: "2026-12-16",
  currency: "INR",
  periods: {
    today: summary,
    lastSevenDays: summary,
    previousSevenDays: summary,
    currentMonthToDate: summary,
    previousMonthComparable: summary,
  },
  monthOverMonth: {
    status: "insufficient_current_data",
    changeAmount: null,
    changePercent: null,
  },
  averageDailySpending: null,
  incomeExpense: {
    netCashFlow: null,
    recordedSavingsRatePercent: null,
    status: "insufficient_income",
  },
  categoryBreakdown: [],
  highestCategory: null,
  dailySpending: [],
  budgets: [],
  recurringCandidates: [],
  savingsGoals: [],
  recommendations: [],
  dataAvailability: {
    hasRecordedTransactions: false,
    hasTransactionsInAnalysisWindow: false,
    hasCurrentMonthExpenses: false,
    hasCurrentMonthIncome: false,
    transactionHistoryMayBeIncomplete: false,
  },
};
const monthlyBudgetOverview = {
  year: 2026,
  month: 12,
  historyComplete: true,
  budgets: [{
    id: "food-budget",
    category: "Food",
    amount: 1000,
    spentAmount: 800,
    expenseCount: 2,
    remainingAmount: 200,
    utilizationPercent: 80,
    status: "approaching",
    updatedAt: "2026-12-01T00:00:00Z",
  }],
};

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function withMockFetch(
  handler: typeof fetch,
  callback: () => Promise<void>,
) {
  const previousFetch = globalThis.fetch;
  const previousApiUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = "https://nemo.example";
  globalThis.fetch = handler;
  try {
    await callback();
  } finally {
    globalThis.fetch = previousFetch;
    if (previousApiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previousApiUrl;
  }
}

describe("financial insights API client", () => {
  it("loads and validates backend-calculated insights with the signed-in token", async () => {
    const previousInfo = console.info;
    const diagnostics: string[] = [];
    console.info = (...args) => diagnostics.push(JSON.stringify(args));
    try {
      await withMockFetch(async (input, init) => {
        assert.match(String(input), /^https:\/\/nemo\.example\/api\/insights\/\?timeZone=/);
        assert.equal(init?.method, undefined);
        assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer user-token");
        return jsonResponse(emptySnapshot);
      }, async () => {
        const result = await loadFinancialInsights("user-token");
        assert.equal(result.dataAvailability.hasRecordedTransactions, false);
      });
      const logs = diagnostics.join("\n");
      assert.match(logs, /"method":"GET"/);
      assert.match(logs, /"route":"\/api\/insights\/"/);
      assert.match(logs, /"status":200/);
      assert.match(logs, /"errorCategory":"none"/);
      assert.doesNotMatch(logs, /user-token/);
    } finally {
      console.info = previousInfo;
    }
  });

  it("reports network failures without logging the token or request contents", async () => {
    const previousWarn = console.warn;
    const diagnostics: string[] = [];
    console.warn = (...args) => diagnostics.push(JSON.stringify(args));
    try {
      await withMockFetch(async () => {
        throw new TypeError("network failure containing private transaction data");
      }, async () => {
        await assert.rejects(
          loadFinancialInsights("private-access-token"),
          (error: unknown) =>
            error instanceof InsightsApiError &&
            error.status === null &&
            /couldn't reach the insights service/.test(error.message),
        );
      });
      const logs = diagnostics.join("\n");
      assert.match(logs, /"method":"GET"/);
      assert.match(logs, /"route":"\/api\/insights\/"/);
      assert.match(logs, /"errorCategory":"network_error"/);
      assert.doesNotMatch(logs, /private-access-token|private transaction data/);
    } finally {
      console.warn = previousWarn;
    }
  });

  it("reports HTTP failure status and category without logging response details", async () => {
    const previousInfo = console.info;
    const diagnostics: string[] = [];
    console.info = (...args) => diagnostics.push(JSON.stringify(args));
    try {
      await withMockFetch(async () => jsonResponse({
        error: "private account details from the backend",
      }, 503), async () => {
        await assert.rejects(
          loadFinancialInsights("private-access-token"),
          (error: unknown) =>
            error instanceof InsightsApiError &&
            error.status === 503 &&
            error.message === "private account details from the backend",
        );
      });
      const logs = diagnostics.join("\n");
      assert.match(logs, /"status":503/);
      assert.match(logs, /"errorCategory":"server_error"/);
      assert.doesNotMatch(logs, /private-access-token|private account details/);
    } finally {
      console.info = previousInfo;
    }
  });

  it("loads budgets for the selected month using the authenticated API", async () => {
    await withMockFetch(async (input, init) => {
      assert.match(String(input), /\/api\/insights\/budgets\?year=2026&month=12$/);
      assert.equal(init?.method, undefined);
      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer user-token");
      return jsonResponse(monthlyBudgetOverview);
    }, async () => {
      const result = await loadMonthlyBudgets("user-token", { year: 2026, month: 12 });
      assert.equal(result.budgets[0]?.spentAmount, 800);
      assert.equal(result.budgets[0]?.remainingAmount, 200);
      assert.equal(result.budgets[0]?.status, "approaching");
    });
  });

  it("surfaces monthly budget API failures instead of returning empty budgets", async () => {
    await withMockFetch(async () => jsonResponse({
      error: "Your monthly budgets couldn't be loaded. Please retry.",
    }, 503), async () => {
      await assert.rejects(
        loadMonthlyBudgets("user-token", { year: 2026, month: 12 }),
        (error: unknown) =>
          error instanceof InsightsApiError &&
          error.status === 503 &&
          /monthly budgets couldn't be loaded/.test(error.message),
      );
    });
  });

  it("rejects malformed insight data instead of treating it as an empty result", async () => {
    await withMockFetch(async () => jsonResponse({ currency: "INR" }), async () => {
      await assert.rejects(loadFinancialInsights("user-token"), InsightsApiError);
    });
  });

  it("saves only a user-selected category and amount without client identity fields", async () => {
    await withMockFetch(async (_input, init) => {
      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer user-token");
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      assert.deepEqual(body, {
        category: "Food",
        amount: "3000.00",
        year: 2026,
        month: 12,
      });
      assert.equal("userId" in body, false);
      return jsonResponse({
        budget: {
          id: "budget-id",
          category: "Food",
          amount: 3000,
          updatedAt: "2026-12-16T00:00:00Z",
        },
      });
    }, async () => {
      const budget = await saveMonthlyBudget("user-token", {
        category: "Food",
        amount: "3000.00",
        year: 2026,
        month: 12,
      });
      assert.equal(budget.amount, 3000);
    });
  });

  it("uses the authenticated API for removal and explanation, and validates explanation identity", async () => {
    await withMockFetch(async (input, init) => {
      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer user-token");
      if (init?.method === "DELETE") {
        assert.match(String(input), /\/budgets\/Food\?year=2026&month=12$/);
        return new Response(null, { status: 204 });
      }
      assert.match(String(input), /\/explanations$/);
      return jsonResponse({ insightId: "budget-food", explanation: "Review this target alongside recorded expenses." });
    }, async () => {
      await removeMonthlyBudget("user-token", "Food", { year: 2026, month: 12 });
      const explanation = await explainFinancialInsight("user-token", "budget-food");
      assert.equal(explanation, "Review this target alongside recorded expenses.");
    });
  });

  it("does not accept an explanation response for a different insight", async () => {
    await withMockFetch(async () => jsonResponse({
      insightId: "other-insight",
      explanation: "An explanation.",
    }), async () => {
      await assert.rejects(
        explainFinancialInsight("user-token", "budget-food"),
        /incomplete explanation/,
      );
    });
  });
});
