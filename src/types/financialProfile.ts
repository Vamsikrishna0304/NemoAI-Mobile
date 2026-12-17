export type AgeRange =
  | "18-24"
  | "25-34"
  | "35-44"
  | "45-54"
  | "55-64"
  | "65+";

export type EmploymentStatus =
  | "employed"
  | "self-employed"
  | "student"
  | "between-jobs"
  | "retired"
  | "other";

export type PayFrequency =
  | "weekly"
  | "biweekly"
  | "twice-monthly"
  | "monthly"
  | "irregular";

export const expenseCategories = [
  "rent",
  "groceries",
  "transport",
  "utilities",
  "shopping",
  "entertainment",
  "subscriptions",
  "healthcare",
  "others",
] as const;

export type ExpenseCategory = (typeof expenseCategories)[number];

export type FinancialProfileDraft = {
  personalInfo: {
    fullName: string;
    ageRange: AgeRange | "";
    employmentStatus: EmploymentStatus | "";
    occupation: string;
  };
  income: {
    primaryAmount: string;
    source: string;
    additionalAmount: string;
    additionalSource: string;
    payFrequency: PayFrequency | "";
  };
  expenses: Record<ExpenseCategory, string>;
  savingsDebt: {
    currentSavings: string;
    currentDebt: string;
    monthlyRepayment: string;
  };
  goals: {
    goals: string;
    challenges: string;
  };
};

export const emptyFinancialProfile: FinancialProfileDraft = {
  personalInfo: {
    fullName: "",
    ageRange: "",
    employmentStatus: "",
    occupation: "",
  },
  income: {
    primaryAmount: "",
    source: "",
    additionalAmount: "",
    additionalSource: "",
    payFrequency: "",
  },
  expenses: {
    rent: "",
    groceries: "",
    transport: "",
    utilities: "",
    shopping: "",
    entertainment: "",
    subscriptions: "",
    healthcare: "",
    others: "",
  },
  savingsDebt: {
    currentSavings: "",
    currentDebt: "",
    monthlyRepayment: "",
  },
  goals: {
    goals: "",
    challenges: "",
  },
};

export const onboardingSteps = [
  "Personal",
  "Income",
  "Expenses",
  "Savings & debt",
  "Goals",
  "Review",
] as const;

export type OnboardingStep = 0 | 1 | 2 | 3 | 4 | 5;

export function mergeFinancialProfile(
  value: Partial<FinancialProfileDraft> | null | undefined,
): FinancialProfileDraft {
  return {
    personalInfo: { ...emptyFinancialProfile.personalInfo, ...value?.personalInfo },
    income: { ...emptyFinancialProfile.income, ...value?.income },
    expenses: { ...emptyFinancialProfile.expenses, ...value?.expenses },
    savingsDebt: { ...emptyFinancialProfile.savingsDebt, ...value?.savingsDebt },
    goals: { ...emptyFinancialProfile.goals, ...value?.goals },
  };
}
