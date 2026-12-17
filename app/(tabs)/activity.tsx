import { useEffect, useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { EmptyState, FinancialError, TransactionRow } from "../../src/components/FinancialCards";
import { FormField, MessageBox, PageShell, PrimaryButton } from "../../src/components/ui";
import { useAuth } from "../../src/context/AuthContext";
import { useFinancialData } from "../../src/context/FinancialDataContext";
import { filterTransactions, isValidIsoDate } from "../../src/lib/finance.ts";
import { expenseCategories, type ExpenseCategory, type TransactionFilters } from "../../src/types/transaction";
import { theme } from "../../src/theme";

type TypeFilter = TransactionFilters["type"];

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export default function ActivityScreen() {
  const { notice } = useLocalSearchParams<{ notice?: string }>();
  const { user } = useAuth();
  const { transactions, loading, transactionsError, refresh } = useFinancialData();
  const [type, setType] = useState<TypeFilter>("all");
  const [category, setCategory] = useState<ExpenseCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    const messages: Record<string, string> = {
      "income-added": "Income saved. Your recorded totals have been refreshed.",
      "expense-added": "Expense saved. Your recorded totals have been refreshed.",
      "transaction-removed": "Transaction deleted. Your recorded totals have been refreshed.",
    };
    if (notice && messages[notice]) {
      setSuccessMessage(messages[notice]);
      router.setParams({ notice: undefined });
    }
  }, [notice]);

  const filterErrors = useMemo(() => {
    const errors: string[] = [];
    if (fromDate && !isValidIsoDate(fromDate)) errors.push("Start date must use YYYY-MM-DD.");
    if (toDate && !isValidIsoDate(toDate)) errors.push("End date must use YYYY-MM-DD.");
    if (isValidIsoDate(fromDate) && isValidIsoDate(toDate) && fromDate > toDate) {
      errors.push("Start date must be on or before end date.");
    }
    return errors;
  }, [fromDate, toDate]);

  const visibleTransactions = useMemo(
    () => filterErrors.length ? [] : filterTransactions(transactions, { type, category, search, fromDate, toDate }),
    [transactions, type, category, search, fromDate, toDate, filterErrors.length],
  );

  return (
    <PageShell>
      <Text style={styles.eyebrow}>YOUR MONEY, YOUR STORY</Text>
      <Text style={styles.title}>Activity</Text>
      <Text style={styles.subtitle}>One place for the income and expenses you’ve added.</Text>

      {successMessage ? <MessageBox tone="success">{successMessage}</MessageBox> : null}
      <View style={styles.actions}>
        <View style={styles.actionButton}>
          <PrimaryButton label="+ Expense" onPress={() => router.push("/transaction/form?type=expense")} disabled={!user} />
        </View>
        <View style={styles.actionButton}>
          <PrimaryButton label="+ Income" onPress={() => router.push("/transaction/form?type=income")} disabled={!user} />
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        disabled={!user}
        onPress={() => router.push("/statements/upload")}
        style={[styles.uploadButton, !user && styles.uploadButtonDisabled]}
      >
        <Text style={styles.uploadButtonText}>Import from a bank statement (optional)</Text>
      </Pressable>

      {!user && <MessageBox tone="info">Sign in to add and view private financial records.</MessageBox>}
      {transactionsError ? <FinancialError message={transactionsError} onRetry={() => void refresh()} /> : null}

      <View style={styles.filters}>
        <FormField
          label="Search"
          value={search}
          onChangeText={setSearch}
          placeholder="Search source, category, or note"
          optional
          accessibilityHint="Filters your transactions by their source, category, payment method, or description."
        />
        <Text style={styles.filterLabel}>TYPE</Text>
        <View style={styles.chips}>
          {(["all", "income", "expense"] as const).map((value) => (
            <FilterChip
              key={value}
              label={value === "all" ? "All" : value === "income" ? "Income" : "Expenses"}
              active={type === value}
              onPress={() => setType(value)}
            />
          ))}
        </View>
        <Text style={styles.filterLabel}>CATEGORY</Text>
        <View style={styles.chips}>
          <FilterChip label="All categories" active={category === "all"} onPress={() => setCategory("all")} />
          {expenseCategories.map((value) => (
            <FilterChip key={value} label={value} active={category === value} onPress={() => setCategory(value)} />
          ))}
        </View>
        <View style={styles.dateFields}>
          <View style={styles.dateField}>
            <FormField label="From date" value={fromDate} onChangeText={setFromDate} placeholder="YYYY-MM-DD" optional maxLength={10} />
          </View>
          <View style={styles.dateField}>
            <FormField label="To date" value={toDate} onChangeText={setToDate} placeholder="YYYY-MM-DD" optional maxLength={10} />
          </View>
        </View>
      </View>

      {filterErrors.map((item) => <MessageBox key={item} tone="error">{item}</MessageBox>)}

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>Transactions</Text>
        <Text style={styles.count}>{visibleTransactions.length} shown</Text>
      </View>

      {loading ? (
        <Text style={styles.loading}>Loading your transactions…</Text>
      ) : !user ? (
        <EmptyState title="Your activity stays private" description="Sign in to securely view your transactions." action="Sign in" onAction={() => router.push("/(auth)/login")} />
      ) : transactionsError && transactions.length === 0 ? (
        <EmptyState title="Records unavailable" description="We couldn’t verify whether you have transactions. Retry to load your account data." action="Try again" onAction={() => void refresh()} />
      ) : transactions.length === 0 && !transactionsError ? (
        <EmptyState
          title="No transactions yet"
          description="Add an income or expense to start seeing your real cash flow here."
          action="Add your first transaction"
          onAction={() => router.push("/transaction/form?type=expense")}
        />
      ) : visibleTransactions.length === 0 && !filterErrors.length ? (
        <EmptyState
          title="No matches"
          description="Try changing your filters or search terms."
          action="Clear filters"
          onAction={() => {
            setType("all");
            setCategory("all");
            setSearch("");
            setFromDate("");
            setToDate("");
          }}
        />
      ) : (
        <View style={styles.list}>
          {visibleTransactions.map((transaction) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              onPress={() => router.push(`/transaction/${transaction.id}`)}
            />
          ))}
        </View>
      )}
    </PageShell>
  );
}

const styles = StyleSheet.create({
  eyebrow: { color: theme.colors.mintText, fontSize: 10, letterSpacing: 1.8, fontWeight: "700" },
  title: { color: theme.colors.text, fontSize: 29, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.colors.muted, fontSize: 13, lineHeight: 20, marginTop: 7, marginBottom: 15 },
  actions: { flexDirection: "row", gap: 10, marginBottom: 15 },
  actionButton: { flex: 1 },
  uploadButton: { alignItems: "center", borderWidth: 1, borderColor: theme.colors.border, borderRadius: 13, paddingVertical: 13, marginBottom: 15 },
  uploadButtonDisabled: { opacity: 0.45 },
  uploadButtonText: { color: theme.colors.mint, fontSize: 12, fontWeight: "700" },
  filters: { backgroundColor: theme.colors.panel, borderRadius: 18, padding: 14, marginBottom: 16 },
  filterLabel: { color: theme.colors.mintText, fontSize: 10, letterSpacing: 1.2, fontWeight: "800", marginBottom: 8 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 15 },
  chip: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 11 },
  chipActive: { backgroundColor: theme.colors.mint, borderColor: theme.colors.mint },
  chipText: { color: theme.colors.muted, fontSize: 11, fontWeight: "700" },
  chipTextActive: { color: theme.colors.background },
  dateFields: { flexDirection: "row", gap: 10 },
  dateField: { flex: 1 },
  listHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 4 },
  sectionTitle: { color: theme.colors.text, fontSize: 18, fontWeight: "800" },
  count: { color: theme.colors.subtle, fontSize: 11 },
  list: { backgroundColor: theme.colors.panel, borderRadius: 18, paddingHorizontal: 14, marginBottom: 12 },
  loading: { color: theme.colors.muted, fontSize: 13, paddingVertical: 24, textAlign: "center" },
});
