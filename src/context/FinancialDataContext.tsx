import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { User } from "@supabase/supabase-js";
import { useAuth } from "./AuthContext";
import { applyTransactionMutation } from "../lib/finance.ts";
import {
  createSavingsGoal,
  createTransaction,
  deleteSavingsGoal,
  deleteTransaction,
  importStatementTransactions as saveStatementTransactions,
  listSavingsGoals,
  listTransactions,
  updateSavingsGoal,
  updateTransaction,
} from "../lib/transactions";
import { isSupabaseConfigured } from "../lib/supabase";
import { loadCloudDraft, type SavedOnboarding } from "../lib/onboarding";
import type {
  FinancialTransaction,
  SavingsGoal,
  SavingsGoalInput,
  TransactionInput,
} from "../types/transaction";
import type { StatementImportRecord } from "../lib/statementReview";

type FinancialDataContextValue = {
  transactions: FinancialTransaction[];
  savingsGoals: SavingsGoal[];
  profile: SavedOnboarding | null;
  loading: boolean;
  error: string | null;
  transactionsError: string | null;
  savingsGoalsError: string | null;
  profileError: string | null;
  refresh: () => Promise<void>;
  addTransaction: (input: TransactionInput) => Promise<void>;
  editTransaction: (id: string, input: TransactionInput) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
  importStatementTransactions: (records: readonly StatementImportRecord[]) => Promise<number>;
  addSavingsGoal: (input: SavingsGoalInput) => Promise<void>;
  editSavingsGoal: (id: string, input: SavingsGoalInput) => Promise<void>;
  removeSavingsGoal: (id: string) => Promise<void>;
};

const FinancialDataContext = createContext<FinancialDataContextValue | null>(null);

function describeError(error: unknown) {
  if (error instanceof Error && error.message) return error.message;
  return "We couldn't load your financial data. Check your connection and try again.";
}

export function FinancialDataProvider({ children }: { children: ReactNode }) {
  const { user, isReady } = useAuth();
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [profile, setProfile] = useState<SavedOnboarding | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);
  const [savingsGoalsError, setSavingsGoalsError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [ownerId, setOwnerId] = useState<string | null>(null);
  const ownerIdRef = useRef<string | null>(null);
  const requestId = useRef(0);

  const refreshForUser = useCallback(async (account: User | null) => {
    const currentRequest = ++requestId.current;
    const keepCurrentData = Boolean(account && ownerIdRef.current === account.id);
    if (!keepCurrentData) {
      ownerIdRef.current = null;
      setOwnerId(null);
      setTransactions([]);
      setSavingsGoals([]);
      setProfile(null);
    }
    setTransactionsError(null);
    setSavingsGoalsError(null);
    setProfileError(null);
    if (!account) {
      setError(null);
      setLoading(false);
      return;
    }
    if (!isSupabaseConfigured) {
      ownerIdRef.current = null;
      setOwnerId(null);
      setTransactions([]);
      setSavingsGoals([]);
      setProfile(null);
      const setupError = "Connect Supabase to load financial records.";
      setTransactionsError(setupError);
      setSavingsGoalsError(setupError);
      setProfileError(setupError);
      setError(setupError);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    const [transactionResult, goalsResult, profileResult] = await Promise.allSettled([
      listTransactions(account),
      listSavingsGoals(account),
      loadCloudDraft(account),
    ]);

    if (currentRequest !== requestId.current) return;
    const failures: string[] = [];
    let transactionError: string | null = null;
    let goalsError: string | null = null;
    let onboardingError: string | null = null;
    if (transactionResult.status === "fulfilled") {
      setTransactions(transactionResult.value);
    } else {
      transactionError = describeError(transactionResult.reason);
      failures.push(`Transactions: ${transactionError}`);
    }
    if (goalsResult.status === "fulfilled") {
      setSavingsGoals(goalsResult.value);
    } else {
      goalsError = describeError(goalsResult.reason);
      failures.push(`Savings goals: ${goalsError}`);
    }
    if (profileResult.status === "fulfilled") {
      setProfile(profileResult.value);
    } else {
      onboardingError = describeError(profileResult.reason);
      failures.push(`Onboarding estimates: ${onboardingError}`);
    }
    setTransactionsError(transactionError);
    setSavingsGoalsError(goalsError);
    setProfileError(onboardingError);
    setError(failures.length ? failures.join("\n") : null);
    ownerIdRef.current = account.id;
    setOwnerId(account.id);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isReady) return;
    void refreshForUser(user);
    return () => {
      requestId.current += 1;
    };
  }, [isReady, refreshForUser, user]);

  const refresh = useCallback(async () => {
    await refreshForUser(user);
  }, [refreshForUser, user]);

  const addTransaction = useCallback(async (input: TransactionInput) => {
    if (!user) throw new Error("Sign in to save a transaction.");
    const transaction = await createTransaction(user, input);
    setTransactions((current) => applyTransactionMutation(current, { type: "add", transaction }));
  }, [user]);

  const editTransaction = useCallback(async (id: string, input: TransactionInput) => {
    if (!user) throw new Error("Sign in to edit a transaction.");
    const transaction = await updateTransaction(user, id, input);
    setTransactions((current) => applyTransactionMutation(current, { type: "edit", transaction }));
  }, [user]);

  const removeTransaction = useCallback(async (id: string) => {
    if (!user) throw new Error("Sign in to delete a transaction.");
    await deleteTransaction(user, id);
    setTransactions((current) => applyTransactionMutation(current, { type: "delete", id }));
  }, [user]);

  const importStatementTransactions = useCallback(async (records: readonly StatementImportRecord[]) => {
    if (!user) throw new Error("Sign in before importing statement transactions.");
    const imported = await saveStatementTransactions(user, records);
    setTransactions((current) => imported.reduce(
      (next, transaction) => applyTransactionMutation(next, { type: "add", transaction }),
      current,
    ));
    return imported.length;
  }, [user]);

  const addSavingsGoal = useCallback(async (input: SavingsGoalInput) => {
    if (!user) throw new Error("Sign in to save a savings goal.");
    const goal = await createSavingsGoal(user, input);
    setSavingsGoals((current) => [goal, ...current]);
  }, [user]);

  const editSavingsGoal = useCallback(async (id: string, input: SavingsGoalInput) => {
    if (!user) throw new Error("Sign in to edit a savings goal.");
    const goal = await updateSavingsGoal(user, id, input);
    setSavingsGoals((current) => current.map((item) => item.id === id ? goal : item));
  }, [user]);

  const removeSavingsGoal = useCallback(async (id: string) => {
    if (!user) throw new Error("Sign in to delete a savings goal.");
    await deleteSavingsGoal(user, id);
    setSavingsGoals((current) => current.filter((item) => item.id !== id));
  }, [user]);

  const ownsData = Boolean(user && ownerId === user.id);
  const value = useMemo(() => ({
    transactions: ownsData ? transactions : [],
    savingsGoals: ownsData ? savingsGoals : [],
    profile: ownsData ? profile : null,
    loading,
    error,
    transactionsError,
    savingsGoalsError,
    profileError,
    refresh,
    addTransaction,
    editTransaction,
    removeTransaction,
    importStatementTransactions,
    addSavingsGoal,
    editSavingsGoal,
    removeSavingsGoal,
  }), [
    transactions, savingsGoals, profile, ownsData, loading, error,
    transactionsError, savingsGoalsError, profileError, refresh,
    addTransaction, editTransaction, removeTransaction, importStatementTransactions,
    addSavingsGoal, editSavingsGoal, removeSavingsGoal,
  ]);
  return <FinancialDataContext.Provider value={value}>{children}</FinancialDataContext.Provider>;
}

export function useFinancialData() {
  const context = useContext(FinancialDataContext);
  if (!context) throw new Error("useFinancialData must be used within FinancialDataProvider.");
  return context;
}
