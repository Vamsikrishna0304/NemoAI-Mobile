import assert from "node:assert/strict";
import test from "node:test";
import { emptyFinancialProfile } from "../types/financialProfile.ts";
import {
  createOnboardingDeviceStorage,
  onboardingDraftKey,
  saveCloudDraftWith,
} from "./onboardingStorage.ts";

const userId = "1b7c20d5-19d1-4832-901d-2252df067be3";
const secureStoreKeyPattern = /^[a-zA-Z0-9._-]+$/;

test("device onboarding drafts save, restore, and clear using valid SecureStore keys", async () => {
  const entries = new Map<string, string>();
  const usedKeys: string[] = [];
  const secureStore = {
    async getItemAsync(key: string) {
      usedKeys.push(key);
      return entries.get(key) ?? null;
    },
    async setItemAsync(key: string, value: string) {
      usedKeys.push(key);
      entries.set(key, value);
    },
    async deleteItemAsync(key: string) {
      usedKeys.push(key);
      entries.delete(key);
    },
  };
  const storage = createOnboardingDeviceStorage(secureStore);
  const profile = {
    ...emptyFinancialProfile,
    personalInfo: { ...emptyFinancialProfile.personalInfo, fullName: "Nemo User" },
  };

  await storage.save(userId, profile, 1);
  const restored = await storage.read(userId);
  assert.deepEqual(restored?.profile, profile);
  assert.equal(restored?.currentStep, 1);
  assert.equal(restored?.completed, false);
  assert.ok(usedKeys.every((key) => secureStoreKeyPattern.test(key)));
  assert.match(onboardingDraftKey(userId, "meta"), secureStoreKeyPattern);

  await storage.clear(userId);
  assert.equal(await storage.read(userId), null);
});

test("device onboarding draft save propagates SecureStore failures", async () => {
  const storeError = new Error("SecureStore rejected draft write");
  const storage = createOnboardingDeviceStorage({
    async getItemAsync() {
      return null;
    },
    async setItemAsync() {
      throw storeError;
    },
    async deleteItemAsync() {},
  });

  await assert.rejects(storage.save(userId, emptyFinancialProfile, 1), (error) => error === storeError);
});

test("cloud onboarding draft uses the financial_profiles schema and propagates errors", async () => {
  let savedPayload: Record<string, unknown> | undefined;
  let savedOptions: { onConflict: "user_id" } | undefined;
  await saveCloudDraftWith(
    async (payload, options) => {
      savedPayload = payload;
      savedOptions = options;
      return { error: null };
    },
    userId,
    emptyFinancialProfile,
    2,
  );
  assert.deepEqual(Object.keys(savedPayload ?? {}).sort(), [
    "completed",
    "current_step",
    "profile_data",
    "updated_at",
    "user_id",
  ]);
  assert.equal(savedPayload?.user_id, userId);
  assert.equal(savedPayload?.profile_data, emptyFinancialProfile);
  assert.equal(savedPayload?.current_step, 2);
  assert.equal(savedPayload?.completed, false);
  assert.equal(typeof savedPayload?.updated_at, "string");
  assert.deepEqual(savedOptions, { onConflict: "user_id" });

  const databaseError = new Error("RLS rejected profile write");
  await assert.rejects(
    saveCloudDraftWith(
      async () => ({ error: databaseError }),
      userId,
      emptyFinancialProfile,
      2,
    ),
    (error) => error === databaseError,
  );
});
