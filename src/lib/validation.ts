import {
  expenseCategories,
  type FinancialProfileDraft,
  type OnboardingStep,
} from "../types/financialProfile";

export type FieldErrors = Record<string, string>;

const amountPattern = /^\d{1,12}(\.\d{1,2})?$/;

export function validateAmount(value: string): string | undefined {
  if (!value) return undefined;
  if (!amountPattern.test(value) || Number(value) < 0) {
    return "Enter a non-negative amount with up to 2 decimal places.";
  }
  return undefined;
}

export function validateOnboardingStep(
  profile: FinancialProfileDraft,
  step: OnboardingStep,
): FieldErrors {
  const errors: FieldErrors = {};
  if (step === 0) {
    const { fullName, ageRange, employmentStatus, occupation } = profile.personalInfo;
    if (fullName.trim().length < 2) errors.fullName = "Enter your name (at least 2 characters).";
    if (fullName.trim().length > 80) errors.fullName = "Keep your name under 80 characters.";
    if (!ageRange) errors.ageRange = "Choose an age range.";
    if (!employmentStatus) errors.employmentStatus = "Choose an employment status.";
    if (occupation.trim().length > 100) errors.occupation = "Keep this under 100 characters.";
  }

  if (step === 1) {
    const primaryAmount = validateAmount(profile.income.primaryAmount);
    const additionalAmount = validateAmount(profile.income.additionalAmount);
    if (primaryAmount) errors.primaryAmount = primaryAmount;
    if (additionalAmount) errors.additionalAmount = additionalAmount;
    if (profile.income.source.length > 100) errors.source = "Keep this under 100 characters.";
    if (profile.income.additionalSource.length > 100) {
      errors.additionalSource = "Keep this under 100 characters.";
    }
  }

  if (step === 2) {
    for (const category of expenseCategories) {
      const error = validateAmount(profile.expenses[category]);
      if (error) errors[category] = error;
    }
  }

  if (step === 3) {
    for (const [field, value] of Object.entries(profile.savingsDebt)) {
      const error = validateAmount(value);
      if (error) errors[field] = error;
    }
  }

  if (step === 4) {
    if (profile.goals.goals.length > 300) errors.goals = "Keep this under 300 characters.";
    if (profile.goals.challenges.length > 300) {
      errors.challenges = "Keep this under 300 characters.";
    }
  }

  return errors;
}
