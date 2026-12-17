import type { SecureStoreOptions } from "expo-secure-store";
import {
  mergeFinancialProfile,
  type FinancialProfileDraft,
  type OnboardingStep,
} from "../types/financialProfile.ts";

type SecureStoreAdapter = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string, options?: SecureStoreOptions): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

type CloudDraftUpsert = (
  payload: {
    user_id: string;
    profile_data: FinancialProfileDraft;
    current_step: OnboardingStep;
    completed: boolean;
    updated_at: string;
  },
  options: { onConflict: "user_id" },
) => PromiseLike<{ error: unknown | null }>;

const draftPrefix = "nemo-onboarding-v1";
const sectionKeys = ["personalInfo", "income", "expenses", "savingsDebt", "goals", "challenges"] as const;

export type SavedOnboarding = {
  profile: FinancialProfileDraft;
  currentStep: OnboardingStep;
  completed: boolean;
  updatedAt: string;
};

export function onboardingDraftKey(userId: string, section: string) {
  if (!/^[a-zA-Z0-9._-]+$/.test(userId)) {
    throw new Error("The signed-in user ID is not valid for secure draft storage.");
  }
  return `${draftPrefix}-${userId}-${section}`;
}

export function createOnboardingDeviceStorage(
  secureStore: SecureStoreAdapter,
  secureDraftOptions?: SecureStoreOptions,
) {
  return {
    async read(userId: string): Promise<SavedOnboarding | null> {
      const [meta, ...sections] = await Promise.all([
        secureStore.getItemAsync(onboardingDraftKey(userId, "meta")),
        ...sectionKeys.map((key) => secureStore.getItemAsync(onboardingDraftKey(userId, key))),
      ]);
      if (!meta && sections.every((section) => section === null)) return null;

      const values: Partial<FinancialProfileDraft> = {};
      sectionKeys.forEach((key, index) => {
        const section = sections[index];
        if (section) {
          if (key === "challenges") {
            values.goals = { ...(values.goals ?? { goals: "", challenges: "" }), challenges: section };
          } else {
            (values as Record<string, unknown>)[key] = JSON.parse(section);
          }
        }
      });
      const metadata = meta
        ? JSON.parse(meta) as { currentStep?: number; completed?: boolean; updatedAt?: string }
        : {};
      const currentStep = Math.max(0, Math.min(5, Number(metadata.currentStep) || 0)) as OnboardingStep;
      return {
        profile: mergeFinancialProfile(values),
        currentStep,
        completed: Boolean(metadata.completed),
        updatedAt: metadata.updatedAt || "",
      };
    },
    async save(
      userId: string,
      profile: FinancialProfileDraft,
      currentStep: OnboardingStep,
      completed = false,
    ): Promise<void> {
      await Promise.all([
        ...sectionKeys.map((key) =>
          secureStore.setItemAsync(
            onboardingDraftKey(userId, key),
            key === "challenges" ? profile.goals.challenges : JSON.stringify(profile[key]),
            secureDraftOptions,
          ),
        ),
        secureStore.setItemAsync(
          onboardingDraftKey(userId, "meta"),
          JSON.stringify({ currentStep, completed, updatedAt: new Date().toISOString() }),
          secureDraftOptions,
        ),
      ]);
    },
    async clear(userId: string): Promise<void> {
      await Promise.all([
        ...sectionKeys.map((key) => secureStore.deleteItemAsync(onboardingDraftKey(userId, key))),
        secureStore.deleteItemAsync(onboardingDraftKey(userId, "meta")),
      ]);
    },
  };
}

export async function saveCloudDraftWith(
  upsert: CloudDraftUpsert,
  userId: string,
  profile: FinancialProfileDraft,
  currentStep: OnboardingStep,
  completed = false,
): Promise<void> {
  const { error } = await upsert(
    {
      user_id: userId,
      profile_data: profile,
      current_step: currentStep,
      completed,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (error) throw error;
}
