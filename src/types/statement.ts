import type { ExpenseCategory, TransactionType } from "./transaction.ts";

export type ParsedStatementTransaction = {
  date: string | null;
  description: string;
  debitAmount: number | null;
  creditAmount: number | null;
  unclassifiedAmount: number | null;
  balance: number | null;
  type: TransactionType | null;
  category: ExpenseCategory | null;
  needsReview: boolean;
  warnings: string[];
  fingerprint: string | null;
};

export type StatementReviewItem = {
  id: string;
  date: string;
  description: string;
  amount: string;
  debitAmount: number | null;
  creditAmount: number | null;
  unclassifiedAmount: number | null;
  type: TransactionType | null;
  category: ExpenseCategory | null;
  balance: number | null;
  warnings: string[];
  needsReview: boolean;
  reviewed: boolean;
  selected: boolean;
  duplicate: boolean;
};
