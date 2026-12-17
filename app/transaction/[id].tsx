import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { MessageBox, PageShell, PrimaryButton, SectionCard } from "../../src/components/ui";
import { useAuth } from "../../src/context/AuthContext";
import { useFinancialData } from "../../src/context/FinancialDataContext";
import { formatMoney, formatTransactionDate } from "../../src/lib/finance.ts";
import type { FinancialTransaction } from "../../src/types/transaction";
import { theme } from "../../src/theme";

function detailFor(transaction: FinancialTransaction) {
  if (transaction.type === "income") {
    return [
      ["Type", "Income"],
      ["Source", transaction.source],
      ["Recurring", transaction.recurring ? "Yes" : "No"],
    ];
  }
  return [
    ["Type", "Expense"],
    ["Category", transaction.category],
    ["Payment method", transaction.paymentMethod || "Not added"],
  ];
}

export default function TransactionDetailScreen() {
  const { id, notice } = useLocalSearchParams<{ id: string; notice?: string }>();
  const { user } = useAuth();
  const { transactions, removeTransaction } = useFinancialData();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const transaction = transactions.find((item) => item.id === id);

  useEffect(() => {
    if (notice !== "updated") return;
    setSuccessMessage("Transaction updated. Your recorded totals have been refreshed.");
    router.setParams({ notice: undefined });
  }, [notice]);

  async function deleteItem() {
    if (!id || !user) return;
    setLoading(true);
    setError("");
    try {
      await removeTransaction(id);
      router.replace({ pathname: "/(tabs)/activity", params: { notice: "transaction-removed" } });
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "We couldn't delete this transaction.");
      setConfirmDelete(false);
    } finally {
      setLoading(false);
    }
  }

  if (!transaction) {
    return (
      <PageShell>
        <Text style={styles.title}>Transaction unavailable</Text>
        <Text style={styles.subtitle}>This entry may have been removed or belongs to another account.</Text>
        <PrimaryButton label="Back to activity" onPress={() => router.replace("/(tabs)/activity")} />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>‹  Back</Text>
      </Pressable>
      <Text style={styles.eyebrow}>TRANSACTION DETAILS</Text>
      <Text style={styles.amount}>
        {transaction.type === "income" ? "+" : "−"}{formatMoney(transaction.amount)}
      </Text>
      <Text style={styles.subtitle}>{formatTransactionDate(transaction.date)}</Text>
      {successMessage ? <MessageBox tone="success">{successMessage}</MessageBox> : null}
      <SectionCard>
        {detailFor(transaction).map(([label, value]) => (
          <DetailRow key={label} label={label} value={value || "Not added"} />
        ))}
        <DetailRow label="Description" value={transaction.description || "Not added"} />
      </SectionCard>
      {error ? <MessageBox tone="error">{error}</MessageBox> : null}
      {confirmDelete ? (
        <View style={styles.confirm}>
          <Text style={styles.confirmTitle}>Delete this transaction?</Text>
          <Text style={styles.confirmText}>This action can’t be undone. Your dashboard totals will update after deletion.</Text>
          <View style={styles.confirmActions}>
            <Pressable onPress={() => setConfirmDelete(false)} style={styles.cancel}>
              <Text style={styles.cancelText}>Keep it</Text>
            </Pressable>
            <Pressable disabled={loading} onPress={() => void deleteItem()} style={styles.delete}>
              <Text style={styles.deleteText}>{loading ? "Deleting…" : "Delete"}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          <PrimaryButton
            label="Edit transaction"
            onPress={() => router.push(`/transaction/form?id=${transaction.id}`)}
          />
          <Pressable onPress={() => setConfirmDelete(true)} style={styles.deleteButton}>
            <Text style={styles.deleteText}>Delete transaction</Text>
          </Pressable>
        </>
      )}
    </PageShell>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-start", paddingVertical: 8, paddingRight: 12, marginBottom: 15 },
  backText: { color: theme.colors.mint, fontSize: 14, fontWeight: "700" },
  eyebrow: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1.7, textAlign: "center" },
  amount: { color: theme.colors.text, fontSize: 32, fontWeight: "800", textAlign: "center", marginTop: 15 },
  title: { color: theme.colors.text, fontSize: 25, fontWeight: "800", marginTop: 20 },
  subtitle: { color: theme.colors.muted, fontSize: 14, textAlign: "center", marginTop: 8, marginBottom: 23 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 15, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border },
  label: { color: theme.colors.muted, fontSize: 13 },
  value: { color: theme.colors.text, fontSize: 13, fontWeight: "700", textAlign: "right", flexShrink: 1 },
  deleteButton: { alignItems: "center", padding: 15, marginTop: 8 },
  deleteText: { color: "#FF9A9A", fontSize: 13, fontWeight: "800" },
  confirm: { borderColor: "#75434C", borderWidth: 1, backgroundColor: theme.colors.dangerBackground, borderRadius: 16, padding: 16, marginTop: 13 },
  confirmTitle: { color: theme.colors.text, fontSize: 15, fontWeight: "800" },
  confirmText: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  confirmActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 14 },
  cancel: { paddingVertical: 10, paddingHorizontal: 14 },
  cancelText: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  delete: { backgroundColor: "#5B303C", paddingVertical: 10, paddingHorizontal: 14, borderRadius: 10 },
});
