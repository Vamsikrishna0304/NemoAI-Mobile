import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { FormField, MessageBox, PageShell, PrimaryButton, SectionCard } from "../../src/components/ui";
import { useAuth } from "../../src/context/AuthContext";
import { useFinancialData } from "../../src/context/FinancialDataContext";
import { getSavingsGoalProgress, validateSavingsGoal } from "../../src/lib/finance.ts";
import { theme } from "../../src/theme";

export default function SavingsGoalFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { user } = useAuth();
  const { savingsGoals, loading: dataLoading, savingsGoalsError, refresh, addSavingsGoal, editSavingsGoal, removeSavingsGoal } = useFinancialData();
  const goal = savingsGoals.find((item) => item.id === id);
  const [title, setTitle] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [currentAmount, setCurrentAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!goal) return;
    setTitle(goal.title);
    setTargetAmount(String(goal.targetAmount));
    setCurrentAmount(String(goal.currentAmount));
    setTargetDate(goal.targetDate ?? "");
  }, [goal]);

  async function save() {
    if (!user) {
      setMessage("Sign in to save a goal to your private account.");
      return;
    }
    const parsedTarget = targetAmount.trim() ? Number(targetAmount) : Number.NaN;
    const parsedCurrent = currentAmount.trim() ? Number(currentAmount) : Number.NaN;
    const input = {
      title,
      targetAmount: parsedTarget,
      currentAmount: parsedCurrent,
      targetDate: targetDate.trim() || null,
    };
    const nextErrors = validateSavingsGoal(input);
    if (targetAmount && !/^\d+(\.\d{1,2})?$/.test(targetAmount)) {
      nextErrors.targetAmount = "Use digits and up to 2 decimal places.";
    }
    if (currentAmount && !/^\d+(\.\d{1,2})?$/.test(currentAmount)) {
      nextErrors.currentAmount = "Use digits and up to 2 decimal places.";
    }
    if (targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
      nextErrors.targetDate = "Use YYYY-MM-DD or leave the date blank.";
    }
    setErrors(nextErrors);
    setMessage("");
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      if (id) await editSavingsGoal(id, input);
      else await addSavingsGoal(input);
      router.replace({ pathname: "/(tabs)/home", params: { notice: "goal-saved" } });
    } catch (saveError) {
      setMessage(saveError instanceof Error ? saveError.message : "We couldn't save this goal. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function deleteGoal() {
    if (!id || !user) return;
    setLoading(true);
    try {
      await removeSavingsGoal(id);
      router.replace({ pathname: "/(tabs)/home", params: { notice: "goal-removed" } });
    } catch (deleteError) {
      setMessage(deleteError instanceof Error ? deleteError.message : "We couldn't remove this goal.");
      setConfirmDelete(false);
    } finally {
      setLoading(false);
    }
  }

  if (id && dataLoading) {
    return (
      <PageShell>
        <View style={styles.loading}>
          <ActivityIndicator color={theme.colors.mint} />
          <Text style={styles.subtitle}>Loading your savings goal…</Text>
        </View>
      </PageShell>
    );
  }

  if (id && !goal && savingsGoalsError) {
    return (
      <PageShell>
        <MessageBox tone="error">{savingsGoalsError}</MessageBox>
        <PrimaryButton label="Retry" onPress={() => void refresh()} />
      </PageShell>
    );
  }

  if (id && !goal) {
    return (
      <PageShell>
        <Text style={styles.title}>Savings goal unavailable</Text>
        <Text style={styles.subtitle}>This goal may have been removed or belongs to another account.</Text>
        <PrimaryButton label="Back to dashboard" onPress={() => router.replace("/(tabs)/home")} />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>‹  Back to dashboard</Text>
      </Pressable>
      <Text style={styles.eyebrow}>YOUR SAVINGS PLAN</Text>
      <Text style={styles.title}>{id ? "Edit your goal" : "Set a savings goal"}</Text>
      <Text style={styles.subtitle}>Add a target and what you’ve saved so far. Nemo only shows progress based on amounts you provide.</Text>
      {message ? <MessageBox tone="error">{message}</MessageBox> : null}
      {!user && <MessageBox tone="error">Sign in to save goals privately.</MessageBox>}
      <SectionCard>
        <FormField label="Goal name" value={title} onChangeText={setTitle} error={errors.title} placeholder="e.g. Emergency fund" maxLength={80} />
        <FormField label="Target amount (INR)" value={targetAmount} onChangeText={setTargetAmount} error={errors.targetAmount} placeholder="0.00" keyboardType="decimal-pad" maxLength={15} />
        <FormField label="Already saved (INR)" value={currentAmount} onChangeText={setCurrentAmount} error={errors.currentAmount} placeholder="Enter your current amount" keyboardType="decimal-pad" maxLength={15} />
        <FormField label="Target date" value={targetDate} onChangeText={setTargetDate} error={errors.targetDate} placeholder="YYYY-MM-DD" optional maxLength={10} />
      </SectionCard>
      {goal ? (
        <View style={styles.progressCard}>
          <Text style={styles.progressLabel}>CURRENT PROGRESS · YOUR ENTERED AMOUNTS</Text>
          <Text style={styles.progress}>{getSavingsGoalProgress(goal)}%</Text>
        </View>
      ) : null}
      <PrimaryButton label={id ? "Save goal changes" : "Save savings goal"} onPress={() => void save()} loading={loading} />
      {id && !confirmDelete ? (
        <Pressable onPress={() => setConfirmDelete(true)} style={styles.deleteButton}>
          <Text style={styles.deleteText}>Delete this goal</Text>
        </Pressable>
      ) : null}
      {confirmDelete ? (
        <View style={styles.confirm}>
          <Text style={styles.confirmText}>Remove “{goal?.title ?? "this goal"}”? This can’t be undone.</Text>
          <View style={styles.actions}>
            <Pressable onPress={() => setConfirmDelete(false)} style={styles.cancel}>
              <Text style={styles.cancelText}>Keep goal</Text>
            </Pressable>
            <Pressable disabled={loading} onPress={() => void deleteGoal()} style={styles.remove}>
              <Text style={styles.removeText}>{loading ? "Removing…" : "Remove"}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </PageShell>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-start", paddingVertical: 8, paddingRight: 12, marginBottom: 15 },
  backText: { color: theme.colors.mint, fontSize: 14, fontWeight: "700" },
  eyebrow: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1.7 },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: "800", marginTop: 7 },
  subtitle: { color: theme.colors.muted, fontSize: 13, lineHeight: 20, marginTop: 8, marginBottom: 20 },
  progressCard: { backgroundColor: theme.colors.panel, padding: 16, borderRadius: 16, marginBottom: 10 },
  progressLabel: { color: theme.colors.mintText, fontSize: 9, fontWeight: "800", letterSpacing: 1 },
  progress: { color: theme.colors.text, fontSize: 25, fontWeight: "800", marginTop: 5 },
  deleteButton: { alignItems: "center", padding: 15 },
  deleteText: { color: "#FF9A9A", fontWeight: "800", fontSize: 13 },
  confirm: { backgroundColor: theme.colors.dangerBackground, borderColor: "#75434C", borderWidth: 1, borderRadius: 14, padding: 14, marginTop: 8 },
  confirmText: { color: theme.colors.text, fontSize: 13, lineHeight: 18 },
  actions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", marginTop: 10 },
  cancel: { padding: 11 },
  cancelText: { color: theme.colors.text, fontSize: 12, fontWeight: "700" },
  remove: { backgroundColor: "#5B303C", borderRadius: 9, padding: 11 },
  removeText: { color: "#FF9A9A", fontSize: 12, fontWeight: "800" },
  loading: { flex: 1, minHeight: 260, alignItems: "center", justifyContent: "center" },
});
