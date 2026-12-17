import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  ChoiceField,
  FormField,
  Label,
  MessageBox,
  NemoMark,
  PageShell,
  PrimaryButton,
  SectionCard,
  StepProgress,
} from "../../src/components/ui";
import { useAuth } from "../../src/context/AuthContext";
import {
  clearDeviceDraft,
  loadCloudDraft,
  newFinancialProfile,
  readDeviceDraft,
  saveCloudDraft,
  saveDeviceDraft,
} from "../../src/lib/onboarding";
import { validateOnboardingStep, type FieldErrors } from "../../src/lib/validation";
import {
  expenseCategories,
  mergeFinancialProfile,
  onboardingSteps,
  type AgeRange,
  type EmploymentStatus,
  type FinancialProfileDraft,
  type OnboardingStep,
  type PayFrequency,
} from "../../src/types/financialProfile";
import { theme } from "../../src/theme";

const ageRanges: { label: string; value: AgeRange }[] = [
  { label: "18–24", value: "18-24" },
  { label: "25–34", value: "25-34" },
  { label: "35–44", value: "35-44" },
  { label: "45–54", value: "45-54" },
  { label: "55–64", value: "55-64" },
  { label: "65+", value: "65+" },
];

const employmentStatuses: { label: string; value: EmploymentStatus }[] = [
  { label: "Employed", value: "employed" },
  { label: "Self-employed", value: "self-employed" },
  { label: "Student", value: "student" },
  { label: "Between jobs", value: "between-jobs" },
  { label: "Retired", value: "retired" },
  { label: "Other", value: "other" },
];

const payFrequencies: { label: string; value: PayFrequency }[] = [
  { label: "Weekly", value: "weekly" },
  { label: "Every 2 weeks", value: "biweekly" },
  { label: "Twice monthly", value: "twice-monthly" },
  { label: "Monthly", value: "monthly" },
  { label: "Irregular", value: "irregular" },
];

const expenseLabels: Record<(typeof expenseCategories)[number], string> = {
  rent: "Rent or housing",
  groceries: "Groceries",
  transport: "Transport",
  utilities: "Utilities",
  shopping: "Shopping",
  entertainment: "Entertainment",
  subscriptions: "Subscriptions",
  healthcare: "Healthcare",
  others: "Other expenses",
};

function displayValue(value: string) {
  return value.trim() ? value : "Not added";
}

export default function OnboardingScreen() {
  const { user, isReady } = useAuth();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const [profile, setProfile] = useState<FinancialProfileDraft>(newFinancialProfile);
  const [step, setStep] = useState<OnboardingStep>(0);
  const [profileCompleted, setProfileCompleted] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    if (!isReady || !user) return;
    const account = user;
    let active = true;

    async function restoreDraft() {
      try {
        let localDraft = null;
        try {
          localDraft = await readDeviceDraft(account.id);
        } catch (error) {
          console.error("Could not read the onboarding device draft:", error);
          if (active) {
            setErrorMessage("We couldn't read the secure device draft. You can still continue and save to your account.");
          }
        }

        let cloudDraft = null;
        try {
          cloudDraft = await loadCloudDraft(account);
        } catch (error) {
          console.error("Could not load the onboarding cloud draft:", error);
          if (active) {
            setErrorMessage("Cloud sync isn't available yet. Check your connection and Supabase setup; this device draft is still available.");
          }
        }
        if (!active) return;

        const restored = cloudDraft && (
          !localDraft ||
          !localDraft.updatedAt ||
          cloudDraft.updatedAt >= localDraft.updatedAt
        ) ? cloudDraft : localDraft;

        if (restored) {
          setProfile(mergeFinancialProfile(restored.profile));
          setStep(restored.currentStep);
          setProfileCompleted(restored.completed);
          if (restored.completed && edit !== "1") {
            router.replace("/(tabs)/home");
            return;
          }
        } else {
          const fullName = typeof account.user_metadata?.full_name === "string"
            ? account.user_metadata.full_name
            : "";
          if (fullName) {
            setProfile((current) => ({
              ...current,
              personalInfo: { ...current.personalInfo, fullName },
            }));
          }
        }
      } finally {
        if (active) setLoaded(true);
      }
    }

    void restoreDraft();
    return () => {
      active = false;
    };
  }, [edit, isReady, user]);

  useEffect(() => {
    if (!loaded || !user) return;
    const timer = setTimeout(() => {
      setSavingDraft(true);
      void saveDeviceDraft(user.id, profile, step, profileCompleted)
        .then(() => setMessage(Platform.OS === "web" ? "Progress syncs to your account when you continue." : "Your progress is saved securely on this device."))
        .catch((error) => {
          console.error("Could not save the onboarding device draft:", error);
          setErrorMessage("We couldn't save the secure device draft. Keep this screen open and try again.");
        })
        .finally(() => setSavingDraft(false));
    }, 650);
    return () => clearTimeout(timer);
  }, [loaded, profile, profileCompleted, step, user]);

  const allErrors = useMemo(() => {
    const errors: FieldErrors = {};
    for (let current = 0; current < 5; current += 1) {
      Object.assign(errors, validateOnboardingStep(profile, current as OnboardingStep));
    }
    return errors;
  }, [profile]);

  function updateProfile<K extends keyof FinancialProfileDraft>(
    section: K,
    field: keyof FinancialProfileDraft[K],
    value: string,
  ) {
    setProfile((current) => ({
      ...current,
      [section]: { ...current[section], [field]: value },
    }));
    setFieldErrors((current) => ({ ...current, [String(field)]: "" }));
    setMessage("");
  }

  async function saveProgress(nextStep: OnboardingStep) {
    if (!user) return;
    setLoading(true);
    setErrorMessage("");
    setMessage("");
    try {
      await saveDeviceDraft(user.id, profile, nextStep, profileCompleted);
      try {
        await saveCloudDraft(user, profile, nextStep, profileCompleted);
        setMessage("Progress saved to your Nemo account.");
      } catch (error) {
        console.error("Could not sync the onboarding step to the cloud:", error);
        setErrorMessage("Your secure device draft is saved, but cloud sync failed. Check your connection or Supabase migration.");
      }
      setStep(nextStep);
      setFieldErrors({});
    } catch (error) {
      console.error("Could not save the onboarding step to the device:", error);
      setErrorMessage("We couldn't save this step securely. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function continueStep() {
    const errors = validateOnboardingStep(profile, step);
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      setErrorMessage("Please check the highlighted fields before continuing.");
      setMessage("");
      return;
    }
    await saveProgress(Math.min(step + 1, 5) as OnboardingStep);
  }

  async function completeOnboarding() {
    if (Object.keys(allErrors).length) {
      setFieldErrors(allErrors);
      setErrorMessage("Please review the highlighted answers before finishing.");
      const firstInvalidStep = [0, 1, 2, 3, 4].find(
        (index) => Object.keys(validateOnboardingStep(profile, index as OnboardingStep)).length > 0,
      );
      if (firstInvalidStep !== undefined) setStep(firstInvalidStep as OnboardingStep);
      return;
    }
    if (!user) return;

    setLoading(true);
    setErrorMessage("");
    setMessage("");
    try {
      await saveDeviceDraft(user.id, profile, 5, false);
      await saveCloudDraft(user, profile, 5, true);
      try {
        await clearDeviceDraft(user.id);
      } catch (cleanupError) {
        console.error("Could not clear the completed onboarding device draft:", cleanupError);
      }
      setProfileCompleted(true);
      router.replace("/(tabs)/home");
    } catch (error) {
      console.error("Could not finish saving the onboarding profile:", error);
      setErrorMessage("We couldn't finish saving your profile. Your device draft is preserved; check your connection and Supabase setup, then try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!isReady || (user && !loaded)) {
    return (
      <PageShell>
        <View style={styles.center}>
          <ActivityIndicator color={theme.colors.mint} size="large" />
          <Text style={styles.loadingText}>Getting your Nemo profile ready…</Text>
        </View>
      </PageShell>
    );
  }

  if (!user) {
    return (
      <PageShell>
        <NemoMark />
        <Text style={styles.title}>Sign in to save your profile</Text>
        <Text style={styles.subtitle}>Your financial details are private. Create an account or sign in before starting onboarding.</Text>
        <PrimaryButton label="Sign in" onPress={() => router.replace("/(auth)/login")} />
        <Pressable onPress={() => router.push("/(auth)/sign-up")} style={styles.linkButton}>
          <Text style={styles.linkText}>Create an account</Text>
        </Pressable>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <View style={styles.topRow}>
        <NemoMark compact />
        <Text style={styles.topTitle}>Let’s make this yours</Text>
      </View>
      <StepProgress current={step + 1} total={onboardingSteps.length} label={onboardingSteps[step]} />
      <View style={styles.nemoTip}>
        <Text style={styles.nemoTipFace}>◕‿◕</Text>
        <Text style={styles.nemoTipText}>Share only what feels comfortable. You can skip every money question.</Text>
      </View>

      {errorMessage ? <MessageBox tone="error">{errorMessage}</MessageBox> : null}
      {message ? <MessageBox tone="success">{message}</MessageBox> : null}
      {savingDraft && <Text style={styles.saving}>Saving your draft…</Text>}

      <SectionCard>
        {step === 0 && (
          <>
            <Text style={styles.sectionTitle}>A little about you</Text>
            <Text style={styles.sectionSubtitle}>This helps Nemo keep your guidance relevant. Only your name, age range, and work status are required.</Text>
            <FormField label="Name" value={profile.personalInfo.fullName} onChangeText={(value) => updateProfile("personalInfo", "fullName", value)} error={fieldErrors.fullName} placeholder="Your name" autoCapitalize="words" maxLength={80} />
            <ChoiceField label="Age range" value={profile.personalInfo.ageRange} options={ageRanges} onChange={(value) => updateProfile("personalInfo", "ageRange", value)} error={fieldErrors.ageRange} />
            <ChoiceField label="Employment status" value={profile.personalInfo.employmentStatus} options={employmentStatuses} onChange={(value) => updateProfile("personalInfo", "employmentStatus", value)} error={fieldErrors.employmentStatus} />
            <FormField label="Occupation" value={profile.personalInfo.occupation} onChangeText={(value) => updateProfile("personalInfo", "occupation", value)} error={fieldErrors.occupation} placeholder="e.g. designer, teacher" optional maxLength={100} />
          </>
        )}

        {step === 1 && (
          <>
            <Text style={styles.sectionTitle}>Income, your way</Text>
            <Text style={styles.sectionSubtitle}>These details are optional. Enter only what you want Nemo to consider.</Text>
            <FormField label="Primary monthly income" value={profile.income.primaryAmount} onChangeText={(value) => updateProfile("income", "primaryAmount", value)} error={fieldErrors.primaryAmount} placeholder="Amount" keyboardType="decimal-pad" optional />
            <FormField label="Income source" value={profile.income.source} onChangeText={(value) => updateProfile("income", "source", value)} error={fieldErrors.source} placeholder="e.g. salary, freelance" optional maxLength={100} />
            <ChoiceField label="Pay frequency" value={profile.income.payFrequency} options={payFrequencies} onChange={(value) => updateProfile("income", "payFrequency", value)} optional />
            <FormField label="Additional monthly income" value={profile.income.additionalAmount} onChangeText={(value) => updateProfile("income", "additionalAmount", value)} error={fieldErrors.additionalAmount} placeholder="Amount" keyboardType="decimal-pad" optional />
            <FormField label="Additional income source" value={profile.income.additionalSource} onChangeText={(value) => updateProfile("income", "additionalSource", value)} error={fieldErrors.additionalSource} placeholder="e.g. side project, rental" optional maxLength={100} />
          </>
        )}

        {step === 2 && (
          <>
            <Text style={styles.sectionTitle}>Monthly expenses</Text>
            <Text style={styles.sectionSubtitle}>Add estimates if you like. Leaving a field blank is completely fine.</Text>
            {expenseCategories.map((category) => (
              <FormField
                key={category}
                label={expenseLabels[category]}
                value={profile.expenses[category]}
                onChangeText={(value) => updateProfile("expenses", category, value)}
                error={fieldErrors[category]}
                placeholder="Monthly amount"
                keyboardType="decimal-pad"
                optional
              />
            ))}
          </>
        )}

        {step === 3 && (
          <>
            <Text style={styles.sectionTitle}>Savings and repayments</Text>
            <Text style={styles.sectionSubtitle}>No judgement and no pressure. Skip anything you’d rather not share.</Text>
            <FormField label="Current savings" value={profile.savingsDebt.currentSavings} onChangeText={(value) => updateProfile("savingsDebt", "currentSavings", value)} error={fieldErrors.currentSavings} placeholder="Amount" keyboardType="decimal-pad" optional />
            <FormField label="Current debt" value={profile.savingsDebt.currentDebt} onChangeText={(value) => updateProfile("savingsDebt", "currentDebt", value)} error={fieldErrors.currentDebt} placeholder="Amount" keyboardType="decimal-pad" optional />
            <FormField label="Monthly debt repayments" value={profile.savingsDebt.monthlyRepayment} onChangeText={(value) => updateProfile("savingsDebt", "monthlyRepayment", value)} error={fieldErrors.monthlyRepayment} placeholder="Amount" keyboardType="decimal-pad" optional />
          </>
        )}

        {step === 4 && (
          <>
            <Text style={styles.sectionTitle}>What matters to you?</Text>
            <Text style={styles.sectionSubtitle}>Your goals and challenges help Nemo understand what good progress looks like for you.</Text>
            <FormField label="Financial goals" value={profile.goals.goals} onChangeText={(value) => updateProfile("goals", "goals", value)} error={fieldErrors.goals} placeholder="What would you like to work toward?" multiline optional maxLength={300} />
            <FormField label="Current financial challenges" value={profile.goals.challenges} onChangeText={(value) => updateProfile("goals", "challenges", value)} error={fieldErrors.challenges} placeholder="Anything making money feel harder right now?" multiline optional maxLength={300} />
          </>
        )}

        {step === 5 && (
          <>
            <Text style={styles.sectionTitle}>Your profile, your call</Text>
            <Text style={styles.sectionSubtitle}>Review what you chose to share. You can go back and change anything.</Text>
            <ReviewRow label="Name" value={profile.personalInfo.fullName} />
            <ReviewRow label="Age range" value={profile.personalInfo.ageRange} />
            <ReviewRow label="Employment" value={profile.personalInfo.employmentStatus} />
            <ReviewRow label="Occupation" value={profile.personalInfo.occupation} />
            <ReviewRow label="Primary income" value={profile.income.primaryAmount} />
            <ReviewRow label="Income source" value={profile.income.source} />
            <ReviewRow label="Pay frequency" value={profile.income.payFrequency} />
            <ReviewRow label="Additional income" value={profile.income.additionalAmount} />
            <ReviewRow label="Additional income source" value={profile.income.additionalSource} />
            {expenseCategories.map((category) => (
              <ReviewRow
                key={category}
                label={expenseLabels[category]}
                value={profile.expenses[category]}
              />
            ))}
            <ReviewRow label="Savings" value={profile.savingsDebt.currentSavings} />
            <ReviewRow label="Debt" value={profile.savingsDebt.currentDebt} />
            <ReviewRow label="Monthly repayment" value={profile.savingsDebt.monthlyRepayment} />
            <ReviewRow label="Goals" value={profile.goals.goals} />
            <ReviewRow label="Challenges" value={profile.goals.challenges} />
          </>
        )}
      </SectionCard>

      <View style={styles.navigation}>
        {step > 0 && (
          <Pressable
            accessibilityRole="button"
            disabled={loading}
            onPress={() => {
              setStep((current) => (current - 1) as OnboardingStep);
              setFieldErrors({});
              setErrorMessage("");
              setMessage("");
            }}
            style={styles.backButton}
          >
            <Text style={styles.backButtonText}>Back</Text>
          </Pressable>
        )}
        {step < 5 ? (
          <View style={styles.nextButton}>
            <PrimaryButton label="Save & continue" onPress={() => void continueStep()} loading={loading} />
          </View>
        ) : (
          <View style={styles.nextButton}>
            <PrimaryButton label="Finish setup" onPress={() => void completeOnboarding()} loading={loading} />
          </View>
        )}
      </View>
      <Text style={styles.privacyNote}>Your information is private to your account. You can update it later.</Text>
    </PageShell>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.reviewRow}>
      <Label>{label}</Label>
      <Text style={styles.reviewValue}>{displayValue(value)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", minHeight: 300 },
  loadingText: { color: theme.colors.muted, fontSize: 14, marginTop: 16 },
  title: { color: theme.colors.text, fontSize: 28, fontWeight: "800", textAlign: "center", marginTop: 12 },
  subtitle: { color: theme.colors.muted, fontSize: 14, lineHeight: 22, textAlign: "center", marginTop: 10, marginBottom: 22 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 24 },
  topTitle: { color: theme.colors.text, fontSize: 18, fontWeight: "800", flex: 1 },
  nemoTip: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#102A35", borderRadius: 14, padding: 12, marginTop: 16, marginBottom: 18 },
  nemoTipFace: { color: theme.colors.mint, fontSize: 19, fontWeight: "700" },
  nemoTipText: { color: theme.colors.muted, fontSize: 12, lineHeight: 18, flex: 1 },
  saving: { color: theme.colors.subtle, fontSize: 11, textAlign: "right", marginTop: -7, marginBottom: 8 },
  sectionTitle: { color: theme.colors.text, fontSize: 22, fontWeight: "800", marginBottom: 7 },
  sectionSubtitle: { color: theme.colors.muted, fontSize: 13, lineHeight: 19, marginBottom: 20 },
  navigation: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 2 },
  backButton: { minHeight: 54, borderRadius: 15, borderWidth: 1, borderColor: theme.colors.border, justifyContent: "center", alignItems: "center", paddingHorizontal: 20, marginTop: 8 },
  backButtonText: { color: theme.colors.text, fontWeight: "700", fontSize: 14 },
  nextButton: { flex: 1 },
  privacyNote: { color: theme.colors.subtle, textAlign: "center", fontSize: 11, lineHeight: 16, marginTop: 16 },
  linkButton: { alignSelf: "center", padding: 12, marginTop: 5 },
  linkText: { color: theme.colors.mint, fontWeight: "800", fontSize: 14 },
  reviewRow: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.colors.border, paddingVertical: 11, gap: 4 },
  reviewValue: { color: theme.colors.text, fontSize: 14, fontWeight: "700" },
});
