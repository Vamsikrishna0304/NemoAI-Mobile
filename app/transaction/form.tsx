import { useEffect, useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import {
  ChoiceField,
  FormField,
  MessageBox,
  PageShell,
  PrimaryButton,
  SectionCard,
} from "../../src/components/ui";
import { useAuth } from "../../src/context/AuthContext";
import { useFinancialData } from "../../src/context/FinancialDataContext";
import { getExpenseCategory, isValidIsoDate, validateTransactionInput } from "../../src/lib/finance.ts";
import { expenseCategories, type ExpenseCategory, type TransactionInput, type TransactionType } from "../../src/types/transaction";
import { theme } from "../../src/theme";

function localDateValue() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function TransactionFormScreen() {
  const params = useLocalSearchParams<{ type?: string; id?: string }>();
  const { user } = useAuth();
  const { transactions, loading: dataLoading, addTransaction, editTransaction } = useFinancialData();
  const transactionId = typeof params.id === "string" ? params.id : "";
  const editing = Boolean(transactionId);
  const existing = transactions.find((item) => item.id === transactionId);
  const requestedType = params.type === "income" ? "income" : "expense";
  const type: TransactionType = existing?.type ?? requestedType;

  const [amount, setAmount] = useState("");
  const [source, setSource] = useState("");
  const [category, setCategory] = useState<ExpenseCategory | "">("");
  const [date, setDate] = useState(localDateValue);
  const [description, setDescription] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [recurring, setRecurring] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!existing) return;
    setAmount(String(existing.amount));
    setDate(existing.date);
    setDescription(existing.description);
    if (existing.type === "income") {
      setSource(existing.source);
      setRecurring(existing.recurring);
    } else {
      setCategory(existing.category);
      setPaymentMethod(existing.paymentMethod);
    }
  }, [existing]);

  const builtInput = useMemo((): TransactionInput | null => {
    const parsedAmount = amount.trim() === "" ? Number.NaN : Number(amount);
    if (type === "income") {
      return {
        type,
        amount: parsedAmount,
        source,
        date,
        description,
        recurring,
      };
    }
    const validCategory = getExpenseCategory(category);
    if (!validCategory) return null;
    return {
      type,
      amount: parsedAmount,
      category: validCategory,
      date,
      description,
      paymentMethod,
    };
  }, [amount, category, date, description, paymentMethod, recurring, source, type]);

  if (editing && dataLoading) {
    return (
      <PageShell>
        <View style={styles.loading}>
          <ActivityIndicator color={theme.colors.mint} />
          <Text style={styles.privacy}>Loading your transaction…</Text>
        </View>
      </PageShell>
    );
  }

  if (editing && !existing) {
    return (
      <PageShell>
        <Text style={styles.title}>Transaction unavailable</Text>
        <Text style={styles.subtitle}>This entry may have been removed or belongs to another account.</Text>
        <PrimaryButton label="Back to activity" onPress={() => router.replace("/(tabs)/activity")} />
      </PageShell>
    );
  }

  async function save() {
    if (!user) {
      setErrorMessage("Sign in to save transactions to your private account.");
      return;
    }
    const nextErrors: Record<string, string> = {};
    if (!builtInput) nextErrors.category = "Choose an expense category.";
    else Object.assign(nextErrors, validateTransactionInput(builtInput));
    if (!/^\d+(\.\d{1,2})?$/.test(amount.trim())) {
      nextErrors.amount = "Use digits and up to 2 decimal places.";
    }
    if (date && !isValidIsoDate(date)) nextErrors.date = "Enter a real date in YYYY-MM-DD format.";
    setErrors(nextErrors);
    setErrorMessage("");
    if (Object.keys(nextErrors).length || !builtInput) return;

    setLoading(true);
    try {
      if (editing) await editTransaction(transactionId, builtInput);
      else await addTransaction(builtInput);
      router.replace(
        editing
          ? { pathname: "/transaction/[id]", params: { id: transactionId, notice: "updated" } }
          : { pathname: "/(tabs)/activity", params: { notice: `${builtInput.type}-added` } },
      );
    } catch (saveError) {
      setErrorMessage(saveError instanceof Error ? saveError.message : "We couldn't save this transaction. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageShell>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>‹  Back</Text>
      </Pressable>
      <Text style={styles.eyebrow}>{editing ? "UPDATE YOUR RECORD" : "MANUAL ENTRY"}</Text>
      <Text style={styles.title}>{editing ? "Edit transaction" : `Add ${type}`}</Text>
      <Text style={styles.subtitle}>Only entries you save are included in your dashboard totals.</Text>
      {errorMessage ? <MessageBox tone="error">{errorMessage}</MessageBox> : null}
      {!user && <MessageBox tone="error">Sign in to keep transactions private to your account.</MessageBox>}

      <View style={styles.typeRow}>
        {(["expense", "income"] as const).map((option) => (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: type === option }}
            disabled={editing}
            onPress={() => router.setParams({ type: option })}
            style={[styles.typeOption, type === option && styles.typeSelected]}
          >
            <Text style={[styles.typeText, type === option && styles.typeTextSelected]}>
              {option === "income" ? "Income" : "Expense"}
            </Text>
          </Pressable>
        ))}
      </View>

      <SectionCard>
        <FormField
          label="Amount (INR)"
          value={amount}
          onChangeText={setAmount}
          error={errors.amount}
          placeholder="0.00"
          keyboardType="decimal-pad"
          optional={false}
          maxLength={15}
        />
        {type === "income" ? (
          <>
            <FormField label="Income source" value={source} onChangeText={setSource} error={errors.source} placeholder="e.g. salary, freelance" maxLength={80} />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: recurring }}
              onPress={() => setRecurring((current) => !current)}
              style={styles.checkboxRow}
            >
              <View style={[styles.checkbox, recurring && styles.checkboxChecked]}>
                {recurring && <Text style={styles.checkmark}>✓</Text>}
              </View>
              <Text style={styles.checkboxLabel}>This income is recurring</Text>
            </Pressable>
          </>
        ) : (
          <>
            <ChoiceField
              label="Category"
              value={category}
              options={expenseCategories.map((value) => ({ label: value, value }))}
              onChange={(value) => setCategory(value as ExpenseCategory)}
              error={errors.category}
            />
            <FormField label="Payment method" value={paymentMethod} onChangeText={setPaymentMethod} error={errors.paymentMethod} placeholder="e.g. card, cash" optional maxLength={80} />
          </>
        )}
        <FormField label="Date" value={date} onChangeText={setDate} error={errors.date} placeholder="YYYY-MM-DD" autoCapitalize="none" maxLength={10} />
        <FormField label="Description" value={description} onChangeText={setDescription} error={errors.description} placeholder="Add a note (optional)" optional maxLength={240} />
      </SectionCard>
      <PrimaryButton label={editing ? "Save changes" : `Save ${type}`} onPress={() => void save()} loading={loading} />
      <Text style={styles.privacy}>Stored under your signed-in account. Amounts must be positive.</Text>
    </PageShell>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-start", paddingVertical: 8, paddingRight: 12, marginBottom: 13 },
  backText: { color: theme.colors.mint, fontSize: 14, fontWeight: "700" },
  eyebrow: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1.7 },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: "800", marginTop: 7 },
  subtitle: { color: theme.colors.muted, fontSize: 13, lineHeight: 20, marginTop: 8, marginBottom: 20 },
  typeRow: { flexDirection: "row", backgroundColor: theme.colors.panel, borderRadius: 14, padding: 4, marginBottom: 16 },
  typeOption: { flex: 1, alignItems: "center", paddingVertical: 11, borderRadius: 11 },
  typeSelected: { backgroundColor: theme.colors.mint },
  typeText: { color: theme.colors.muted, fontSize: 13, fontWeight: "700" },
  typeTextSelected: { color: theme.colors.background },
  checkboxRow: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 18, paddingVertical: 4 },
  checkbox: { width: 21, height: 21, borderRadius: 6, borderWidth: 1, borderColor: theme.colors.border, alignItems: "center", justifyContent: "center" },
  checkboxChecked: { backgroundColor: theme.colors.mint, borderColor: theme.colors.mint },
  checkmark: { color: theme.colors.background, fontSize: 14, fontWeight: "800" },
  checkboxLabel: { color: theme.colors.text, fontSize: 13, fontWeight: "600" },
  privacy: { color: theme.colors.subtle, textAlign: "center", fontSize: 11, lineHeight: 16, marginTop: 15 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 260 },
});
