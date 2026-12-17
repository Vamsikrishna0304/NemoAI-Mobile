import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyTransactionMutation, getMonthlySummary } from "./finance.ts";
import {
  createStatementReviewItems,
  prepareStatementImport,
  refreshStatementDuplicateFlags,
  updateStatementReviewItem,
} from "./statementReview.ts";
import { formatFileSize, maximumStatementBytes, validatePdfSelection } from "./statementValidation.ts";
import type { ExpenseTransaction, FinancialTransaction } from "../types/transaction.ts";
import type { ParsedStatementTransaction } from "../types/statement.ts";

function parsedExpense(overrides: Partial<ParsedStatementTransaction> = {}): ParsedStatementTransaction {
  return {
    date: "2026-12-01",
    description: "Grocery Market",
    debitAmount: 125,
    creditAmount: null,
    unclassifiedAmount: null,
    balance: 875,
    type: "expense",
    category: "Food",
    needsReview: false,
    warnings: [],
    fingerprint: null,
    ...overrides,
  };
}

function savedExpense(overrides: Partial<ExpenseTransaction> = {}): ExpenseTransaction {
  return {
    id: "saved-1",
    userId: "user-1",
    type: "expense",
    amount: 125,
    category: "Food",
    date: "2026-12-01",
    description: "grocery market",
    paymentMethod: "",
    createdAt: "",
    updatedAt: "",
    ...overrides,
  };
}

describe("statement file validation", () => {
  it("accepts a bounded PDF and rejects invalid types, empty files, and oversized files", () => {
    assert.equal(validatePdfSelection({
      name: "statement.pdf",
      mimeType: "application/pdf",
      size: 2048,
    }), null);
    assert.match(validatePdfSelection({
      name: "statement.txt",
      mimeType: "text/plain",
      size: 2048,
    }) ?? "", /\.pdf/);
    assert.match(validatePdfSelection({
      name: "statement.pdf",
      mimeType: "application/pdf",
      size: 0,
    }) ?? "", /empty/);
    assert.match(validatePdfSelection({
      name: "statement.pdf",
      mimeType: "application/pdf",
      size: maximumStatementBytes + 1,
    }) ?? "", /10 MB/);
  });

  it("shows a readable selected-file size", () => {
    assert.equal(formatFileSize(0), "0 B");
    assert.equal(formatFileSize(1024), "1.0 KB");
    assert.equal(formatFileSize(1024 * 1024), "1.0 MB");
  });
});

describe("statement review and confirmed imports", () => {
  it("flags duplicates from manual entries and leaves them unselected", () => {
    const [item] = createStatementReviewItems([parsedExpense()], [savedExpense()]);
    assert.equal(item.duplicate, true);
    assert.equal(item.selected, false);
    assert.equal(prepareStatementImport([item]).duplicateCount, 1);
    assert.equal(prepareStatementImport([item]).records.length, 0);
  });

  it("rechecks duplicate flags after editing or removing a repeated statement row", () => {
    const items = createStatementReviewItems([parsedExpense(), parsedExpense()], []);
    assert.equal(items[0].duplicate, false);
    assert.equal(items[1].duplicate, true);
    const edited = updateStatementReviewItem(items, items[0].id, { amount: "126.00" }, []);
    assert.equal(edited[1].duplicate, false);
    const afterRemoval = refreshStatementDuplicateFlags([edited[1]], []);
    assert.equal(afterRemoval[0].duplicate, false);
  });

  it("requires correction for uncertain rows and supports editing before selection", () => {
    const [item] = createStatementReviewItems([
      parsedExpense({
        date: null,
        debitAmount: null,
        type: null,
        category: null,
        needsReview: true,
        warnings: ["Date and direction could not be read."],
      }),
    ], []);
    assert.equal(item.selected, false);

    const edited = updateStatementReviewItem([item], item.id, {
      date: "2026-12-02",
      description: "Freelance project",
      amount: "250.50",
      type: "income",
      selected: true,
    }, [])[0];
    assert.equal(edited.needsReview, true);
    assert.equal(edited.reviewed, true);
    assert.equal(edited.type, "income");

    const prepared = prepareStatementImport([edited]);
    assert.deepEqual(prepared.errors, {});
    assert.equal(prepared.records.length, 1);
    assert.deepEqual(prepared.records[0].input, {
      type: "income",
      amount: 250.5,
      source: "Freelance project",
      date: "2026-12-02",
      description: "",
      recurring: false,
    });
  });

  it("imports only selected, valid rows and reflects the saved transaction in dashboard calculations", () => {
    const items = createStatementReviewItems([
      parsedExpense(),
      parsedExpense({
        date: "2026-12-02",
        description: "Taxi fare",
        debitAmount: 50,
        balance: 825,
        category: "Transport",
      }),
    ], []);
    const selected = updateStatementReviewItem(items, items[1].id, { selected: false }, []);
    const prepared = prepareStatementImport(selected);
    assert.equal(prepared.records.length, 1);
    assert.equal(prepared.records[0].sourceFingerprint.length > 0, true);

    const input = prepared.records[0].input;
    assert.equal(input.type, "expense");
    const saved: FinancialTransaction = {
      id: "imported-1",
      userId: "user-1",
      ...input,
      sourceFingerprint: prepared.records[0].sourceFingerprint,
      createdAt: "",
      updatedAt: "",
    };
    const dashboardRows = applyTransactionMutation([], { type: "add", transaction: saved });
    assert.equal(getMonthlySummary(dashboardRows, new Date(2026, 11, 16)).expenses, 125);
    assert.equal(getMonthlySummary(dashboardRows, new Date(2026, 11, 16)).transactionCount, 1);
  });

  it("does not produce import records for a selected row with an invalid date or amount", () => {
    const [item] = createStatementReviewItems([
      parsedExpense({ date: "2026-02-30", debitAmount: 0 }),
    ], []);
    const prepared = prepareStatementImport([{ ...item, selected: true }]);
    assert.equal(prepared.records.length, 0);
    assert.ok(prepared.errors[item.id].date);
    assert.ok(prepared.errors[item.id].amount);
  });
});
