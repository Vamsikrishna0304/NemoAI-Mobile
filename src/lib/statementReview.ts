import {
  createStatementFingerprint,
  isValidIsoDate,
  validateTransactionInput,
} from "./finance.ts";
import type { FinancialTransaction, TransactionInput } from "../types/transaction.ts";
import type {
  ParsedStatementTransaction,
  StatementReviewItem,
} from "../types/statement.ts";

export type StatementImportRecord = {
  input: TransactionInput;
  sourceFingerprint: string;
};

function rowAmount(row: StatementReviewItem) {
  if (!/^\d+(\.\d{1,2})?$/.test(row.amount.trim())) return null;
  const amount = Number(row.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

export function statementFingerprint(row: StatementReviewItem) {
  const amount = rowAmount(row);
  return createStatementFingerprint(row.date, row.type, amount, row.description);
}

function existingFingerprints(transactions: readonly FinancialTransaction[]) {
  return new Set(transactions.flatMap((transaction) => {
    const fingerprint = createStatementFingerprint(
      transaction.date,
      transaction.type,
      transaction.amount,
      transaction.type === "income" ? transaction.source : transaction.description,
    );
    return fingerprint ? [fingerprint] : [];
  }));
}

export function createStatementReviewItems(
  parsed: readonly ParsedStatementTransaction[],
  existing: readonly FinancialTransaction[],
): StatementReviewItem[] {
  const known = existingFingerprints(existing);
  const seen = new Set<string>();
  return parsed.map((item, index) => {
    const bothAmounts = item.debitAmount !== null && item.creditAmount !== null;
    const amount = bothAmounts ? null : item.debitAmount ?? item.creditAmount ?? item.unclassifiedAmount;
    const type = bothAmounts ? null : item.type;
    const provisional: StatementReviewItem = {
      id: `${Date.now().toString(36)}-${index.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      date: item.date ?? "",
      description: item.description,
      amount: amount === null ? "" : amount.toFixed(2),
      debitAmount: item.debitAmount,
      creditAmount: item.creditAmount,
      unclassifiedAmount: item.unclassifiedAmount,
      type,
      category: item.category,
      balance: item.balance,
      warnings: item.warnings,
      needsReview: item.needsReview,
      reviewed: !item.needsReview,
      selected: false,
      duplicate: false,
    };
    const fingerprint = statementFingerprint(provisional);
    const duplicate = Boolean(fingerprint && (known.has(fingerprint) || seen.has(fingerprint)));
    if (fingerprint) seen.add(fingerprint);
    return {
      ...provisional,
      duplicate,
      selected: !item.needsReview && !duplicate,
    };
  });
}

export function updateStatementReviewItem(
  items: readonly StatementReviewItem[],
  id: string,
  patch: Partial<Omit<StatementReviewItem, "id" | "duplicate" | "needsReview" | "reviewed">>,
  existing: readonly FinancialTransaction[],
): StatementReviewItem[] {
  const updated = items.map((item) => item.id === id ? { ...item, ...patch } : item);
  const reviewed = updated.map((item) => ({
    ...item,
    reviewed: item.id === id && (
      "date" in patch || "description" in patch || "amount" in patch ||
      "type" in patch || "category" in patch || ("selected" in patch && patch.selected)
    ) ? true : item.reviewed,
  }));
  return refreshStatementDuplicateFlags(reviewed, existing);
}

export function refreshStatementDuplicateFlags(
  items: readonly StatementReviewItem[],
  existing: readonly FinancialTransaction[],
): StatementReviewItem[] {
  const known = existingFingerprints(existing);
  const seen = new Set<string>();
  return items.map((item) => {
    const fingerprint = statementFingerprint(item);
    const duplicate = Boolean(fingerprint && (known.has(fingerprint) || seen.has(fingerprint)));
    if (fingerprint) seen.add(fingerprint);
    return {
      ...item,
      duplicate,
      selected: duplicate ? false : item.selected,
    };
  });
}

export function validateStatementReviewItem(row: StatementReviewItem) {
  const amount = rowAmount(row);
  const errors: Record<string, string> = {};
  if (!isValidIsoDate(row.date)) errors.date = "Enter a valid date in YYYY-MM-DD format.";
  if (amount === null) errors.amount = "Enter an amount greater than zero with up to 2 decimal places.";
  if (!row.type) errors.type = "Choose income or expense.";

  if (amount !== null && row.type === "income") {
    Object.assign(errors, validateTransactionInput({
      type: "income",
      amount,
      source: row.description,
      date: row.date,
      description: "",
      recurring: false,
    }));
  } else if (amount !== null && row.type === "expense") {
    Object.assign(errors, validateTransactionInput({
      type: "expense",
      amount,
      category: row.category ?? "Other",
      date: row.date,
      description: row.description,
      paymentMethod: "",
    }));
  }
  return errors;
}

export function prepareStatementImport(items: readonly StatementReviewItem[]) {
  const records: StatementImportRecord[] = [];
  const errors: Record<string, Record<string, string>> = {};
  let duplicateCount = 0;
  for (const row of items) {
    if (row.duplicate) {
      duplicateCount += 1;
      continue;
    }
    if (!row.selected) continue;
    const rowErrors = validateStatementReviewItem(row);
    const fingerprint = statementFingerprint(row);
    if (!fingerprint) rowErrors.fingerprint = "Complete the transaction details before importing.";
    if (!fingerprint || Object.keys(rowErrors).length) {
      errors[row.id] = rowErrors;
      continue;
    }

    const amount = rowAmount(row);
    if (amount === null || !row.type) continue;
    const input: TransactionInput = row.type === "income"
      ? {
          type: "income",
          amount,
          source: row.description.trim(),
          date: row.date,
          description: "",
          recurring: false,
        }
      : {
          type: "expense",
          amount,
          category: row.category ?? "Other",
          date: row.date,
          description: row.description.trim(),
          paymentMethod: "",
        };
    records.push({ input, sourceFingerprint: fingerprint });
  }
  return { records, errors, duplicateCount };
}
