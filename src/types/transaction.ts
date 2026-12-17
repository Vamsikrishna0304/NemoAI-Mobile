export const expenseCategories = [
  "Food",
  "Transport",
  "Shopping",
  "Bills",
  "Education",
  "Healthcare",
  "Entertainment",
  "Housing",
  "Other",
] as const;

export type ExpenseCategory = (typeof expenseCategories)[number];
export type TransactionType = "income" | "expense";

type TransactionBase = {
  id: string;
  userId: string;
  amount: number;
  date: string;
  description: string;
  sourceFingerprint?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type IncomeTransaction = TransactionBase & {
  type: "income";
  source: string;
  recurring: boolean;
};

export type ExpenseTransaction = TransactionBase & {
  type: "expense";
  category: ExpenseCategory;
  paymentMethod: string;
};

export type FinancialTransaction = IncomeTransaction | ExpenseTransaction;

export type TransactionInput =
  | {
      type: "income";
      amount: number;
      source: string;
      date: string;
      description: string;
      recurring: boolean;
    }
  | {
      type: "expense";
      amount: number;
      category: ExpenseCategory;
      date: string;
      description: string;
      paymentMethod: string;
    };

export type TransactionFilters = {
  type: TransactionType | "all";
  category: ExpenseCategory | "all";
  fromDate: string;
  toDate: string;
  search: string;
};

export type SavingsGoal = {
  id: string;
  userId: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SavingsGoalInput = {
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string | null;
};
