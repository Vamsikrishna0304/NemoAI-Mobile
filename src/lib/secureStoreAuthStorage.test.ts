import assert from "node:assert/strict";
import test from "node:test";
import {
  createSecureStoreAuthStorage,
  SUPABASE_AUTH_STORAGE_KEY,
} from "./secureStoreAuthStorage.ts";

const validSecureStoreKey = /^[a-zA-Z0-9._-]+$/;

test("Supabase auth uses a stable SecureStore-compatible key", () => {
  assert.equal(SUPABASE_AUTH_STORAGE_KEY, "nemo-auth-session");
  assert.match(SUPABASE_AUTH_STORAGE_KEY, validSecureStoreKey);
});

test("SecureStore auth adapter reads, writes, chunks, and removes sessions", async () => {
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
  const storage = createSecureStoreAuthStorage(secureStore);
  const session = JSON.stringify({ access_token: "token".repeat(900) });

  await storage.setItem(SUPABASE_AUTH_STORAGE_KEY, session);
  assert.equal(await storage.getItem(SUPABASE_AUTH_STORAGE_KEY), session);
  assert.ok(usedKeys.length > 3, "large sessions should be stored in multiple chunks");
  assert.ok(usedKeys.every((key) => validSecureStoreKey.test(key)), "all native keys must be valid");

  await storage.removeItem(SUPABASE_AUTH_STORAGE_KEY);
  assert.equal(await storage.getItem(SUPABASE_AUTH_STORAGE_KEY), null);
});
