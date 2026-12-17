import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { User } from "@supabase/supabase-js";
import {
  emptyFinancialProfile,
  mergeFinancialProfile,
  type FinancialProfileDraft,
  type OnboardingStep,
} from "../types/financialProfile";
import { requireSupabase } from "./supabase";
import {
  createOnboardingDeviceStorage,
  saveCloudDraftWith,
  type SavedOnboarding,
} from "./onboardingStorage";

const secureDraftOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export type { SavedOnboarding } from "./onboardingStorage";

const deviceDraftStorage = createOnboardingDeviceStorage(SecureStore, secureDraftOptions);

export async function readDeviceDraft(userId: string): Promise<SavedOnboarding | null> {
  return Platform.OS === "web" ? null : deviceDraftStorage.read(userId);
}

export async function saveDeviceDraft(
  userId: string,
  profile: FinancialProfileDraft,
  currentStep: OnboardingStep,
  completed = false,
): Promise<void> {
  if (Platform.OS === "web") return;
  await deviceDraftStorage.save(userId, profile, currentStep, completed);
}

export async function clearDeviceDraft(userId: string): Promise<void> {
  if (Platform.OS === "web") return;
  await deviceDraftStorage.clear(userId);
}

export async function loadCloudDraft(user: User): Promise<SavedOnboarding | null> {
  const { data, error } = await requireSupabase()
    .from("financial_profiles")
    .select("profile_data,current_step,completed,updated_at")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    profile: mergeFinancialProfile(data.profile_data as Partial<FinancialProfileDraft>),
    currentStep: Math.max(0, Math.min(5, Number(data.current_step) || 0)) as OnboardingStep,
    completed: Boolean(data.completed),
    updatedAt: data.updated_at,
  };
}

export async function saveCloudDraft(
  user: User,
  profile: FinancialProfileDraft,
  currentStep: OnboardingStep,
  completed = false,
): Promise<void> {
  const client = requireSupabase();
  await saveCloudDraftWith(
    (payload, options) => client.from("financial_profiles").upsert(payload, options),
    user.id,
    profile,
    currentStep,
    completed,
  );
}

export const newFinancialProfile = () => mergeFinancialProfile(emptyFinancialProfile);
