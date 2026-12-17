import {
  expenseCategories,
  type ExpenseCategory,
  type FinancialTransaction,
  type SavingsGoal,
  type SavingsGoalInput,
  type TransactionFilters,
  type TransactionInput,
} from "../types/transaction.ts";

export type TransactionErrors = Record<string, string>;

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

export function validateTransactionInput(input: TransactionInput): TransactionErrors {
  const errors: TransactionErrors = {};
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 999999999999.99) {
    errors.amount = "Enter an amount greater than zero with up to 2 decimal places.";
  } else if (Number(input.amount.toFixed(2)) !== input.amount) {
    errors.amount = "Enter no more than 2 decimal places.";
  }
  if (!isValidIsoDate(input.date)) errors.date = "Enter a valid date in YYYY-MM-DD format.";
  if (input.description.trim().length > 240) errors.description = "Keep the description under 240 characters.";

  if (input.type === "income") {
    if (!input.source.trim()) errors.source = "Enter an income source.";
    if (input.source.trim().length > 80) errors.source = "Keep the source under 80 characters.";
  } else {
    if (!(expenseCategories as readonly string[]).includes(input.category)) {
      errors.category = "Choose an expense category.";
    }
    if (input.paymentMethod.length > 80) errors.paymentMethod = "Keep this under 80 characters.";
  }
  return errors;
}

export function validateSavingsGoal(input: SavingsGoalInput): TransactionErrors {
  const errors: TransactionErrors = {};
  if (input.title.trim().length < 2 || input.title.trim().length > 80) {
    errors.title = "Enter a goal name between 2 and 80 characters.";
  }
  if (!Number.isFinite(input.targetAmount) || input.targetAmount <= 0 ||
      input.targetAmount > 999999999999.99 || Number(input.targetAmount.toFixed(2)) !== input.targetAmount) {
    errors.targetAmount = "Enter a target greater than zero with up to 2 decimal places.";
  }
  if (!Number.isFinite(input.currentAmount) || input.currentAmount < 0 ||
      input.currentAmount > 999999999999.99 || Number(input.currentAmount.toFixed(2)) !== input.currentAmount) {
    errors.currentAmount = "Enter an amount of zero or more with up to 2 decimal places.";
  }
  if (input.targetDate && !isValidIsoDate(input.targetDate)) {
    errors.targetDate = "Enter a valid date in YYYY-MM-DD format.";
  }
  return errors;
}

export function getMonthBounds(date = new Date()) {
  const year = date.getFullYear();
  const month = date.getMonth();
  return {
    from: `${year}-${String(month + 1).padStart(2, "0")}-01`,
    to: `${year}-${String(month + 1).padStart(2, "0")}-${String(new Date(year, month + 1, 0).getDate()).padStart(2, "0")}`,
  };
}

export function getMonthlySummary(
  transactions: readonly FinancialTransaction[],
  date = new Date(),
) {
  const { from, to } = getMonthBounds(date);
  const currentMonth = transactions.filter((item) => item.date >= from && item.date <= to);
  const incomeCents = currentMonth.reduce(
    (total, item) => total + (item.type === "income" ? Math.round(item.amount * 100) : 0),
    0,
  );
  const expensesCents = currentMonth.reduce(
    (total, item) => total + (item.type === "expense" ? Math.round(item.amount * 100) : 0),
    0,
  );
  const income = incomeCents / 100;
  const expenses = expensesCents / 100;
  const expensesByCategory = expenseCategories
    .map((category) => ({
      category,
      amount: currentMonth.reduce(
        (total, item) =>
          total + (item.type === "expense" && item.category === category ? Math.round(item.amount * 100) : 0),
        0,
      ) / 100,
    }))
    .filter((entry) => entry.amount > 0)
    .sort((left, right) => right.amount - left.amount);

  return {
    income,
    expenses,
    netCashFlow: income - expenses,
    transactionCount: currentMonth.length,
    expensesByCategory,
  };
}

export function filterTransactions(
  transactions: readonly FinancialTransaction[],
  filters: TransactionFilters,
): FinancialTransaction[] {
  const query = filters.search.trim().toLocaleLowerCase();
  return transactions.filter((item) => {
    if (filters.type !== "all" && item.type !== filters.type) return false;
    if (
      filters.category !== "all" &&
      (item.type !== "expense" || item.category !== filters.category)
    ) return false;
    if (filters.fromDate && item.date < filters.fromDate) return false;
    if (filters.toDate && item.date > filters.toDate) return false;
    if (!query) return true;
    const searchable = item.type === "income"
      ? `${item.amount} ${item.date} ${item.source} ${item.description}`
      : `${item.amount} ${item.date} ${item.category} ${item.paymentMethod} ${item.description}`;
    return searchable.toLocaleLowerCase().includes(query);
  });
}

export type TransactionMutation =
  | { type: "add"; transaction: FinancialTransaction }
  | { type: "edit"; transaction: FinancialTransaction }
  | { type: "delete"; id: string };

export function applyTransactionMutation(
  current: readonly FinancialTransaction[],
  mutation: TransactionMutation,
): FinancialTransaction[] {
  if (mutation.type === "delete") return current.filter((item) => item.id !== mutation.id);
  if (mutation.type === "add") {
    return [mutation.transaction, ...current].sort((a, b) => b.date.localeCompare(a.date));
  }
  return current
    .map((item) => item.id === mutation.transaction.id ? mutation.transaction : item)
    .sort((a, b) => b.date.localeCompare(a.date));
}

export function getSavingsGoalProgress(goal: SavingsGoal) {
  return Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100));
}

export function getExpenseCategory(value: string): ExpenseCategory | undefined {
  return (expenseCategories as readonly string[]).includes(value)
    ? value as ExpenseCategory
    : undefined;
}

export function createStatementFingerprint(
  date: string | null,
  type: "income" | "expense" | null,
  amount: number | null,
  description: string,
): string | null {
  const normalizedDescription = description.trim().replace(/\s+/g, " ").toLowerCase();
  if (!date || !type || amount === null || !Number.isFinite(amount) ||
      amount <= 0 || !normalizedDescription) return null;
  return JSON.stringify([date, type, Math.round(amount * 100), normalizedDescription]);
}

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatTransactionDate(value: string): string {
  if (!isValidIsoDate(value)) return value;
  const [year, month, day] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function onboardingMonthlyExpenseEstimate(
  expenses: Record<string, string> | undefined,
): number | null {
  if (!expenses) return null;
  const values = Object.values(expenses).filter((value) => value.trim() !== "");
  if (values.length === 0 || values.some((value) => !/^\d+(\.\d{1,2})?$/.test(value))) {
    return null;
  }
  return values.reduce((total, value) => total + Math.round(Number(value) * 100), 0) / 100;
}
