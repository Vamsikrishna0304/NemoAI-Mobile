import type { User } from "@supabase/supabase-js";
import { requireSupabase } from "./supabase";
import type {
  ExpenseCategory,
  FinancialTransaction,
  SavingsGoal,
  SavingsGoalInput,
  TransactionInput,
} from "../types/transaction";
import type { StatementImportRecord } from "./statementReview";

type TransactionRow = {
  id: string;
  user_id: string;
  type: "income" | "expense";
  amount: number | string;
  category: string | null;
  source: string | null;
  date: string;
  description: string | null;
  source_fingerprint: string | null;
  payment_method: string | null;
  recurring: boolean;
  created_at: string;
  updated_at: string;
};

type SavingsGoalRow = {
  id: string;
  user_id: string;
  title: string;
  target_amount: number | string;
  current_amount: number | string;
  target_date: string | null;
  created_at: string;
  updated_at: string;
};

function mapTransaction(row: TransactionRow): FinancialTransaction {
  const base = {
    id: row.id,
    userId: row.user_id,
    amount: Number(row.amount),
    date: row.date,
    description: row.description ?? "",
    sourceFingerprint: row.source_fingerprint,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (row.type === "income") {
    return {
      ...base,
      type: "income",
      source: row.source ?? "",
      recurring: row.recurring,
    };
  }
  return {
    ...base,
    type: "expense",
    category: row.category as ExpenseCategory,
    paymentMethod: row.payment_method ?? "",
  };
}

function mapGoal(row: SavingsGoalRow): SavingsGoal {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    targetAmount: Number(row.target_amount),
    currentAmount: Number(row.current_amount),
    targetDate: row.target_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function transactionPayload(input: TransactionInput, sourceFingerprint?: string | null) {
  return {
    type: input.type,
    amount: input.amount,
    category: input.type === "expense" ? input.category : null,
    source: input.type === "income" ? input.source.trim() : null,
    date: input.date,
    description: input.description.trim() || null,
    payment_method: input.type === "expense" ? input.paymentMethod.trim() || null : null,
    recurring: input.type === "income" && input.recurring,
    ...(sourceFingerprint !== undefined ? { source_fingerprint: sourceFingerprint } : {}),
  };
}

export async function listTransactions(user: User): Promise<FinancialTransaction[]> {
  const { data, error } = await requireSupabase()
    .from("transactions")
    .select("*")
    .eq("user_id", user.id)
    .order("date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(5000);
  if (error) throw error;
  return (data as TransactionRow[]).map(mapTransaction);
}

export async function createTransaction(
  user: User,
  input: TransactionInput,
): Promise<FinancialTransaction> {
  const { data, error } = await requireSupabase()
    .from("transactions")
    .insert({ user_id: user.id, ...transactionPayload(input) })
    .select("*")
    .single();
  if (error) throw error;
  return mapTransaction(data as TransactionRow);
}

export async function importStatementTransactions(
  user: User,
  records: readonly StatementImportRecord[],
): Promise<FinancialTransaction[]> {
  if (!records.length) return [];
  const rows = records.map(({ input, sourceFingerprint }) => ({
    user_id: user.id,
    ...transactionPayload(input, sourceFingerprint),
  }));
  const { data, error } = await requireSupabase()
    .from("transactions")
    .upsert(rows, {
      onConflict: "user_id,source_fingerprint",
      ignoreDuplicates: true,
    })
    .select("*");
  if (error) throw error;
  return (data as TransactionRow[]).map(mapTransaction);
}

export async function updateTransaction(
  user: User,
  id: string,
  input: TransactionInput,
): Promise<FinancialTransaction> {
  const { data, error } = await requireSupabase()
    .from("transactions")
    .update(transactionPayload(input))
    .eq("user_id", user.id)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return mapTransaction(data as TransactionRow);
}

export async function deleteTransaction(user: User, id: string): Promise<void> {
  const { error, count } = await requireSupabase()
    .from("transactions")
    .delete({ count: "exact" })
    .eq("user_id", user.id)
    .eq("id", id);
  if (error) throw error;
  if (count === 0) throw new Error("This transaction was not found or is no longer available.");
}

export async function listSavingsGoals(user: User): Promise<SavingsGoal[]> {
  const { data, error } = await requireSupabase()
    .from("savings_goals")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data as SavingsGoalRow[]).map(mapGoal);
}

export async function createSavingsGoal(
  user: User,
  input: SavingsGoalInput,
): Promise<SavingsGoal> {
  const { data, error } = await requireSupabase()
    .from("savings_goals")
    .insert({
      user_id: user.id,
      title: input.title.trim(),
      target_amount: input.targetAmount,
      current_amount: input.currentAmount,
      target_date: input.targetDate,
    })
    .select("*")
    .single();
  if (error) throw error;
  return mapGoal(data as SavingsGoalRow);
}

export async function updateSavingsGoal(
  user: User,
  id: string,
  input: SavingsGoalInput,
): Promise<SavingsGoal> {
  const { data, error } = await requireSupabase()
    .from("savings_goals")
    .update({
      title: input.title.trim(),
      target_amount: input.targetAmount,
      current_amount: input.currentAmount,
      target_date: input.targetDate,
    })
    .eq("user_id", user.id)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return mapGoal(data as SavingsGoalRow);
}

export async function deleteSavingsGoal(user: User, id: string): Promise<void> {
  const { error, count } = await requireSupabase()
    .from("savings_goals")
    .delete({ count: "exact" })
    .eq("user_id", user.id)
    .eq("id", id);
  if (error) throw error;
  if (count === 0) throw new Error("This savings goal was not found or is no longer available.");
}
