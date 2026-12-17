import { useMemo, useState } from "react";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  ChoiceField,
  FormField,
  MessageBox,
  PageShell,
  PrimaryButton,
  SectionCard,
  StepProgress,
} from "../../src/components/ui";
import { useFinancialData } from "../../src/context/FinancialDataContext";
import { useStatementImport } from "../../src/context/StatementImportContext";
import {
  prepareStatementImport,
  validateStatementReviewItem,
} from "../../src/lib/statementReview";
import { formatMoney } from "../../src/lib/finance.ts";
import { expenseCategories, type ExpenseCategory } from "../../src/types/transaction";
import { theme } from "../../src/theme";

export default function StatementReviewScreen() {
  const { filename, items, updateItem, removeItem, clearReview } = useStatementImport();
  const { importStatementTransactions } = useFinancialData();
  const [errors, setErrors] = useState<Record<string, Record<string, string>>>({});
  const [errorMessage, setErrorMessage] = useState("");
  const [importing, setImporting] = useState(false);
  const [success, setSuccess] = useState<{ imported: number; skipped: number } | null>(null);

  const prepared = useMemo(() => prepareStatementImport(items), [items]);
  const selectedCount = items.filter((item) => item.selected).length;
  const reviewCount = items.filter((item) =>
    item.duplicate || (item.needsReview && !item.reviewed) ||
    Object.keys(validateStatementReviewItem(item)).length > 0,
  ).length;

  function selectReadyRows() {
    for (const item of items) {
      if (
        item.duplicate ||
        (item.needsReview && !item.reviewed) ||
        Object.keys(validateStatementReviewItem(item)).length > 0
      ) continue;
      updateItem(item.id, { selected: true });
    }
  }

  async function importSelected() {
    setErrorMessage("");
    if (!selectedCount) {
      setErrorMessage("Select at least one complete transaction to import.");
      return;
    }
    if (Object.keys(prepared.errors).length) {
      setErrors(prepared.errors);
      setErrorMessage("Review the highlighted fields before importing.");
      return;
    }

    setImporting(true);
    try {
      const imported = await importStatementTransactions(prepared.records);
      setSuccess({
        imported,
        skipped: prepared.duplicateCount + prepared.records.length - imported,
      });
    } catch (saveError) {
      setErrorMessage(saveError instanceof Error ? saveError.message : "The selected transactions could not be saved. Please retry.");
    } finally {
      setImporting(false);
    }
  }

  if (success) {
    return (
      <PageShell>
        <Text style={styles.eyebrow}>IMPORT COMPLETE</Text>
        <Text style={styles.title}>Import complete</Text>
        <MessageBox tone="success">
          {success.imported} {success.imported === 1 ? "transaction was" : "transactions were"} added to Activity.
          {success.skipped ? ` ${success.skipped} duplicate${success.skipped === 1 ? " was" : "s were"} skipped.` : ""}
        </MessageBox>
        <Text style={styles.subtitle}>Your dashboard and transaction list now include the confirmed entries.</Text>
        <PrimaryButton
          label="View Activity"
          onPress={() => {
            clearReview();
            router.replace("/(tabs)/activity");
          }}
        />
      </PageShell>
    );
  }

  if (!items.length) {
    return (
      <PageShell>
        <Text style={styles.eyebrow}>STATEMENT REVIEW</Text>
        <Text style={styles.title}>No transactions to review</Text>
        <Text style={styles.subtitle}>Upload a readable statement first, or continue with manual entry.</Text>
        <PrimaryButton label="Choose a PDF" onPress={() => router.replace("/statements/upload")} />
        <Pressable onPress={() => router.replace("/(tabs)/activity")} style={styles.manualLink}>
          <Text style={styles.manualLinkText}>Go to Activity for manual entry</Text>
        </Pressable>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>‹  Back to upload</Text>
      </Pressable>
      <Text style={styles.eyebrow}>REVIEW BEFORE SAVING</Text>
      <Text style={styles.title}>Review transactions</Text>
      <Text style={styles.subtitle}>
        {filename ?? "Statement"} · {items.length} rows found. Nothing is saved until you confirm below.
      </Text>
      <StepProgress current={2} total={2} label="Review and confirm" />

      {errorMessage ? <MessageBox tone="error">{errorMessage}</MessageBox> : null}
      {reviewCount ? (
        <MessageBox tone="info">
          {reviewCount} row{reviewCount === 1 ? "" : "s"} need review or appear to duplicate a saved transaction. Check the warnings before selecting them.
        </MessageBox>
      ) : null}

      <View style={styles.summaryRow}>
        <Text style={styles.summaryText}>{selectedCount} selected</Text>
        <Pressable accessibilityRole="button" onPress={selectReadyRows}>
          <Text style={styles.selectAll}>Select ready rows</Text>
        </Pressable>
      </View>

      {items.map((item, index) => {
        const rowErrors = errors[item.id] ?? {};
        const currentErrors = validateStatementReviewItem(item);
        const needsReview = item.duplicate || (item.needsReview && !item.reviewed) ||
          Object.keys(currentErrors).length > 0;
        return (
          <SectionCard key={item.id}>
            <View style={styles.rowHeader}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.selected, disabled: item.duplicate }}
                disabled={item.duplicate}
                onPress={() => updateItem(item.id, { selected: !item.selected })}
                style={[styles.checkbox, item.selected && styles.checkboxSelected, item.duplicate && styles.checkboxDisabled]}
              >
                {item.selected ? <Text style={styles.checkmark}>✓</Text> : null}
              </Pressable>
              <View style={styles.rowTitleCopy}>
                <Text style={styles.rowTitle}>Transaction {index + 1}</Text>
                <Text style={[styles.rowStatus, item.duplicate && styles.duplicateStatus]}>
                  {item.duplicate ? "POSSIBLE DUPLICATE" : needsReview ? "NEEDS REVIEW" : "READY TO IMPORT"}
                </Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => removeItem(item.id)} style={styles.removeButton}>
                <Text style={styles.removeText}>Remove</Text>
              </Pressable>
            </View>

            {item.warnings.length ? (
              <View style={styles.warningList}>
                {item.warnings.map((warning, warningIndex) => (
                  <Text key={`${item.id}-warning-${warningIndex}`} style={styles.warningText}>• {warning}</Text>
                ))}
              </View>
            ) : null}
            {item.debitAmount !== null && item.creditAmount !== null ? (
              <Text style={styles.extractedValues}>
                Extracted debit: {formatMoney(item.debitAmount)} · credit: {formatMoney(item.creditAmount)}
              </Text>
            ) : item.unclassifiedAmount !== null ? (
              <Text style={styles.extractedValues}>
                Extracted amount: {formatMoney(item.unclassifiedAmount)} · choose its type below
              </Text>
            ) : null}

            <FormField
              label="Date"
              value={item.date}
              onChangeText={(date) => updateItem(item.id, { date })}
              error={rowErrors.date}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              maxLength={10}
            />
            <FormField
              label={item.type === "income" ? "Income source / description" : "Description"}
              value={item.description}
              onChangeText={(description) => updateItem(item.id, { description })}
              error={rowErrors.source ?? rowErrors.description}
              placeholder="Enter the statement description"
              maxLength={item.type === "income" ? 80 : 240}
            />
            <FormField
              label="Amount (INR)"
              value={item.amount}
              onChangeText={(amount) => updateItem(item.id, { amount })}
              error={rowErrors.amount}
              placeholder="Enter amount"
              keyboardType="decimal-pad"
              maxLength={15}
            />
            <ChoiceField
              label="Type"
              value={item.type ?? ""}
              options={[
                { label: "Income", value: "income" },
                { label: "Expense", value: "expense" },
              ]}
              onChange={(value) => updateItem(item.id, {
                type: value as "income" | "expense",
                category: value === "expense" ? item.category ?? "Other" : null,
              })}
              error={rowErrors.type}
            />
            {item.type === "expense" ? (
              <ChoiceField
                label="Category"
                value={item.category ?? ""}
                options={expenseCategories.map((category) => ({ label: category, value: category }))}
                onChange={(category) => updateItem(item.id, { category: category as ExpenseCategory })}
                error={rowErrors.category}
              />
            ) : null}
            {item.balance !== null ? (
              <Text style={styles.balance}>Statement balance (not imported): {formatMoney(item.balance)}</Text>
            ) : null}
            {rowErrors.fingerprint ? <Text style={styles.fieldError}>{rowErrors.fingerprint}</Text> : null}
          </SectionCard>
        );
      })}

      {!items.length ? (
        <MessageBox tone="info">All extracted rows have been removed. Nothing will be imported.</MessageBox>
      ) : null}

      <PrimaryButton
        label={importing ? "Saving selected transactions…" : `Confirm import · ${selectedCount}`}
        onPress={() => void importSelected()}
        loading={importing}
        disabled={!selectedCount || importing}
      />
      <Text style={styles.privacy}>Only selected rows are saved. Unselected rows remain in this review until you leave it.</Text>
    </PageShell>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-start", paddingVertical: 8, paddingRight: 12, marginBottom: 13 },
  backText: { color: theme.colors.mint, fontSize: 14, fontWeight: "700" },
  eyebrow: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  title: { color: theme.colors.text, fontSize: 27, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.colors.muted, fontSize: 13, lineHeight: 20, marginTop: 8, marginBottom: 18 },
  summaryRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: 15 },
  summaryText: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  selectAll: { color: theme.colors.mint, fontSize: 12, fontWeight: "700" },
  rowHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 13 },
  checkbox: { width: 24, height: 24, borderWidth: 1, borderColor: theme.colors.border, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  checkboxSelected: { backgroundColor: theme.colors.mint, borderColor: theme.colors.mint },
  checkboxDisabled: { opacity: 0.4 },
  checkmark: { color: theme.colors.background, fontSize: 15, fontWeight: "900" },
  rowTitleCopy: { flex: 1 },
  rowTitle: { color: theme.colors.text, fontSize: 14, fontWeight: "800" },
  rowStatus: { color: theme.colors.mintText, fontSize: 9, fontWeight: "800", letterSpacing: 0.8, marginTop: 3 },
  duplicateStatus: { color: "#FFB9A6" },
  removeButton: { padding: 8 },
  removeText: { color: "#FF9A9A", fontSize: 11, fontWeight: "700" },
  warningList: { backgroundColor: theme.colors.panelRaised, borderRadius: 10, padding: 10, marginBottom: 13 },
  warningText: { color: "#E8C994", fontSize: 11, lineHeight: 17 },
  extractedValues: { color: theme.colors.muted, fontSize: 11, lineHeight: 17, marginBottom: 13 },
  balance: { color: theme.colors.subtle, fontSize: 11, marginBottom: 12 },
  fieldError: { color: theme.colors.danger, fontSize: 12, marginBottom: 12 },
  privacy: { color: theme.colors.subtle, textAlign: "center", fontSize: 11, lineHeight: 16, marginTop: 13 },
  manualLink: { alignItems: "center", padding: 14 },
  manualLinkText: { color: theme.colors.mint, fontWeight: "700", fontSize: 13 },
});
