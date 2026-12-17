import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";
import {
  createSecureStoreAuthStorage,
  SUPABASE_AUTH_STORAGE_KEY,
} from "./secureStoreAuthStorage";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const nativeStorageOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

const secureSessionStorage = createSecureStoreAuthStorage(SecureStore, nativeStorageOptions);

const webSessionStorage = {
  getItem: async (key: string) =>
    typeof window === "undefined" ? null : window.sessionStorage.getItem(key),
  setItem: async (key: string, value: string) => {
    if (typeof window !== "undefined") window.sessionStorage.setItem(key, value);
  },
  removeItem: async (key: string) => {
    if (typeof window !== "undefined") window.sessionStorage.removeItem(key);
  },
};

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        storageKey: SUPABASE_AUTH_STORAGE_KEY,
        storage: Platform.OS === "web" ? webSessionStorage : secureSessionStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export function requireSupabase() {
  if (!supabase) {
    throw new Error(
      "Authentication is not connected yet. Add the public Supabase URL and anon key to mobile/.env, then restart Expo.",
    );
  }
  return supabase;
}
