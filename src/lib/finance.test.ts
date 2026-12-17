import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyTransactionMutation,
  filterTransactions,
  getMonthBounds,
  getMonthlySummary,
  getSavingsGoalProgress,
  isValidIsoDate,
  onboardingMonthlyExpenseEstimate,
  validateSavingsGoal,
  validateTransactionInput,
} from "./finance.ts";
import type {
  ExpenseTransaction,
  FinancialTransaction,
  IncomeTransaction,
  SavingsGoal,
} from "../types/transaction.ts";

const income = (id: string, amount: number, date: string): IncomeTransaction => ({
  id,
  userId: "user-1",
  type: "income",
  amount,
  source: "Salary",
  recurring: false,
  date,
  description: "",
  createdAt: date,
  updatedAt: date,
});

const expense = (
  id: string,
  amount: number,
  category: ExpenseTransaction["category"],
  date: string,
): ExpenseTransaction => ({
  id,
  userId: "user-1",
  type: "expense",
  amount,
  category,
  paymentMethod: "",
  date,
  description: "Test entry",
  createdAt: date,
  updatedAt: date,
});

describe("financial calculations", () => {
  it("calculates current-month totals and category breakdown without counting older records", () => {
    const rows: FinancialTransaction[] = [
      income("in-1", 5000, "2026-05-01"),
      expense("ex-1", 100, "Food", "2026-05-03"),
      expense("ex-2", 250, "Housing", "2026-05-04"),
      income("old", 9000, "2026-04-30"),
    ];
    assert.deepEqual(getMonthBounds(new Date(2026, 4, 17)), {
      from: "2026-05-01",
      to: "2026-05-31",
    });
    assert.deepEqual(getMonthlySummary(rows, new Date(2026, 4, 17)), {
      income: 5000,
      expenses: 350,
      netCashFlow: 4650,
      transactionCount: 3,
      expensesByCategory: [
        { category: "Housing", amount: 250 },
        { category: "Food", amount: 100 },
      ],
    });
  });

  it("keeps an empty month at zero instead of supplying demo values", () => {
    assert.deepEqual(getMonthlySummary([], new Date(2026, 4, 17)), {
      income: 0,
      expenses: 0,
      netCashFlow: 0,
      transactionCount: 0,
      expensesByCategory: [],
    });
  });
});

describe("transaction validation and filters", () => {
  it("rejects non-positive amounts and invalid calendar dates", () => {
    const errors = validateTransactionInput({
      type: "expense",
      amount: -2,
      category: "Food",
      date: "2026-02-30",
      description: "",
      paymentMethod: "",
    });
    assert.ok(errors.amount);
    assert.ok(errors.date);
    assert.equal(isValidIsoDate("2026-02-28"), true);
    assert.equal(isValidIsoDate("2026-02-30"), false);
  });

  it("requires a named income source and accepts a positive income entry", () => {
    const valid = validateTransactionInput({
      type: "income",
      amount: 125.5,
      source: "Freelance",
      date: "2026-05-11",
      description: "",
      recurring: true,
    });
    const invalid = validateTransactionInput({
      type: "income",
      amount: 125.5,
      source: " ",
      date: "2026-05-11",
      description: "",
      recurring: true,
    });
    assert.deepEqual(valid, {});
    assert.ok(invalid.source);
    assert.deepEqual(
      validateTransactionInput({
        type: "expense",
        amount: 0.3,
        category: "Food",
        date: "2026-05-11",
        description: "",
        paymentMethod: "",
      }),
      {},
    );
  });

  it("adds fractional transaction amounts using whole cents", () => {
    const rows: FinancialTransaction[] = [
      expense("ex-1", 0.1, "Food", "2026-05-03"),
      expense("ex-2", 0.2, "Food", "2026-05-04"),
    ];
    assert.equal(getMonthlySummary(rows, new Date(2026, 4, 17)).expenses, 0.3);
  });

  it("filters by type, category, dates, and case-insensitive search", () => {
    const rows: FinancialTransaction[] = [
      income("in-1", 500, "2026-05-01"),
      expense("food", 40, "Food", "2026-05-05"),
      expense("travel", 30, "Transport", "2026-05-12"),
    ];
    assert.deepEqual(
      filterTransactions(rows, {
        type: "expense",
        category: "Food",
        fromDate: "2026-05-03",
        toDate: "2026-05-08",
        search: "TEST",
      }).map((row) => row.id),
      ["food"],
    );
    assert.deepEqual(
      filterTransactions(rows, {
        type: "income",
        category: "all",
        fromDate: "",
        toDate: "",
        search: "salary",
      }).map((row) => row.id),
      ["in-1"],
    );
  });
});

describe("transaction mutations and goal progress", () => {
  it("adds, edits, and deletes entries in the shared transaction state", () => {
    const original: FinancialTransaction[] = [income("in-1", 500, "2026-05-01")];
    const added = expense("ex-1", 50, "Food", "2026-05-02");
    const afterAdd = applyTransactionMutation(original, { type: "add", transaction: added });
    assert.deepEqual(afterAdd.map((row) => row.id), ["ex-1", "in-1"]);

    const edited = { ...added, amount: 75 };
    const afterEdit = applyTransactionMutation(afterAdd, { type: "edit", transaction: edited });
    assert.equal(afterEdit.find((row) => row.id === "ex-1")?.amount, 75);

    const afterDelete = applyTransactionMutation(afterEdit, { type: "delete", id: "ex-1" });
    assert.deepEqual(afterDelete.map((row) => row.id), ["in-1"]);
  });

  it("validates goal targets and caps displayed progress at the target", () => {
    const goal: SavingsGoal = {
      id: "goal-1",
      userId: "user-1",
      title: "Emergency fund",
      targetAmount: 1000,
      currentAmount: 1200,
      targetDate: null,
      createdAt: "",
      updatedAt: "",
    };
    assert.equal(getSavingsGoalProgress(goal), 100);
    assert.ok(validateSavingsGoal({
      title: "Trip",
      targetAmount: 0,
      currentAmount: 0,
      targetDate: null,
    }).targetAmount);
  });

  it("only totals onboarding expense estimates when all supplied values are valid", () => {
    assert.equal(onboardingMonthlyExpenseEstimate({ rent: "900", food: "120.50" }), 1020.5);
    assert.equal(onboardingMonthlyExpenseEstimate({ rent: "", food: "" }), null);
    assert.equal(onboardingMonthlyExpenseEstimate({ rent: "12abc" }), null);
  });
});
