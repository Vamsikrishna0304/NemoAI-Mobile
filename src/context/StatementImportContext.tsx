import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useFinancialData } from "./FinancialDataContext";
import { useAuth } from "./AuthContext";
import {
  createStatementReviewItems,
  refreshStatementDuplicateFlags,
  updateStatementReviewItem,
} from "../lib/statementReview";
import type {
  ParsedStatementTransaction,
  StatementReviewItem,
} from "../types/statement";

type StatementImportContextValue = {
  filename: string | null;
  items: StatementReviewItem[];
  beginReview: (filename: string, rows: readonly ParsedStatementTransaction[]) => void;
  updateItem: (
    id: string,
    patch: Partial<Omit<StatementReviewItem, "id" | "duplicate" | "needsReview" | "reviewed">>,
  ) => void;
  removeItem: (id: string) => void;
  clearReview: () => void;
};

const StatementImportContext = createContext<StatementImportContextValue | null>(null);

export function StatementImportProvider({ children }: { children: ReactNode }) {
  const { transactions } = useFinancialData();
  const { user } = useAuth();
  const [filename, setFilename] = useState<string | null>(null);
  const [items, setItems] = useState<StatementReviewItem[]>([]);
  const [reviewUserId, setReviewUserId] = useState<string | null>(null);

  useEffect(() => {
    setFilename(null);
    setItems([]);
    setReviewUserId(user?.id ?? null);
  }, [user?.id]);

  const beginReview = useCallback((selectedFilename: string, rows: readonly ParsedStatementTransaction[]) => {
    if (!user) return;
    setFilename(selectedFilename);
    setReviewUserId(user.id);
    setItems(createStatementReviewItems(rows, transactions));
  }, [transactions, user]);

  const updateItem = useCallback((
    id: string,
    patch: Partial<Omit<StatementReviewItem, "id" | "duplicate" | "needsReview" | "reviewed">>,
  ) => {
    setItems((current) => updateStatementReviewItem(current, id, patch, transactions));
  }, [transactions]);

  const removeItem = useCallback((id: string) => {
    setItems((current) => refreshStatementDuplicateFlags(
      current.filter((item) => item.id !== id),
      transactions,
    ));
  }, [transactions]);

  const clearReview = useCallback(() => {
    setFilename(null);
    setItems([]);
  }, []);

  const value = useMemo(() => ({
    filename: reviewUserId === user?.id ? filename : null,
    items: reviewUserId === user?.id ? items : [],
    beginReview,
    updateItem,
    removeItem,
    clearReview,
  }), [filename, items, reviewUserId, user?.id, beginReview, updateItem, removeItem, clearReview]);

  return <StatementImportContext.Provider value={value}>{children}</StatementImportContext.Provider>;
}

export function useStatementImport() {
  const context = useContext(StatementImportContext);
  if (!context) throw new Error("useStatementImport must be used within StatementImportProvider.");
  return context;
}
