import { Pressable, StyleSheet, Text, View } from "react-native";
import { formatMoney, formatTransactionDate } from "../lib/finance.ts";
import { theme } from "../theme";
import type { FinancialTransaction } from "../types/transaction";

export function TransactionRow({
  transaction,
  onPress,
}: {
  transaction: FinancialTransaction;
  onPress: () => void;
}) {
  const isIncome = transaction.type === "income";
  const title = isIncome ? transaction.source : transaction.category;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${isIncome ? "Income" : "Expense"} ${title}, ${formatMoney(transaction.amount)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.transaction, pressed && styles.pressed]}
    >
      <View style={[styles.transactionIcon, isIncome ? styles.incomeIcon : styles.expenseIcon]}>
        <Text style={styles.iconText}>{isIncome ? "+" : "−"}</Text>
      </View>
      <View style={styles.transactionCopy}>
        <Text style={styles.transactionTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.transactionMeta} numberOfLines={1}>
          {formatTransactionDate(transaction.date)}
          {transaction.description ? ` · ${transaction.description}` : ""}
        </Text>
      </View>
      <Text style={[styles.transactionAmount, isIncome ? styles.incomeAmount : styles.expenseAmount]}>
        {isIncome ? "+" : "−"}{formatMoney(transaction.amount)}
      </Text>
    </Pressable>
  );
}

export function EmptyState({
  title,
  description,
  action,
  onAction,
}: {
  title: string;
  description: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyMark}><Text style={styles.emptyFace}>◕‿◕</Text></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDescription}>{description}</Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} style={styles.emptyAction}>
          <Text style={styles.emptyActionText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function FinancialError({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View accessibilityRole="alert" style={styles.error}>
      <Text style={styles.errorTitle}>We couldn’t refresh your finances</Text>
      <Text style={styles.errorText}>{message}</Text>
      {onRetry ? (
        <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  transaction: {
    minHeight: 70,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  pressed: { opacity: 0.75 },
  transactionIcon: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  incomeIcon: { backgroundColor: "#173B3D" },
  expenseIcon: { backgroundColor: "#302C37" },
  iconText: { color: theme.colors.mint, fontSize: 20, fontWeight: "700" },
  transactionCopy: { flex: 1, minWidth: 0 },
  transactionTitle: { color: theme.colors.text, fontSize: 14, fontWeight: "700" },
  transactionMeta: { color: theme.colors.subtle, fontSize: 11, marginTop: 4 },
  transactionAmount: { fontSize: 13, fontWeight: "700", maxWidth: "42%" },
  incomeAmount: { color: theme.colors.mint },
  expenseAmount: { color: theme.colors.text },
  empty: { alignItems: "center", paddingVertical: 27, paddingHorizontal: 15 },
  emptyMark: { width: 50, height: 50, borderRadius: 25, backgroundColor: theme.colors.mintSoft, alignItems: "center", justifyContent: "center", marginBottom: 13 },
  emptyFace: { color: "#123B43", fontSize: 18, fontWeight: "700" },
  emptyTitle: { color: theme.colors.text, fontSize: 15, fontWeight: "800", textAlign: "center" },
  emptyDescription: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 7, maxWidth: 310 },
  emptyAction: { paddingVertical: 10, paddingHorizontal: 15, backgroundColor: theme.colors.mint, borderRadius: 12, marginTop: 14 },
  emptyActionText: { color: theme.colors.background, fontWeight: "800", fontSize: 12 },
  error: { borderWidth: 1, borderColor: "#75434C", backgroundColor: theme.colors.dangerBackground, borderRadius: 14, padding: 14, marginBottom: 14 },
  errorTitle: { color: theme.colors.text, fontWeight: "800", fontSize: 13 },
  errorText: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, marginTop: 5 },
  retry: { alignSelf: "flex-start", marginTop: 9, paddingVertical: 4 },
  retryText: { color: theme.colors.mint, fontSize: 12, fontWeight: "800" },
});
