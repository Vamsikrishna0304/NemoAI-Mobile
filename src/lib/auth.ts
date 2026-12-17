import * as Linking from "expo-linking";
import type { User } from "@supabase/supabase-js";
import { requireSupabase } from "./supabase";
import { removeCurrentDevicePushRegistration } from "./pushNotifications.ts";

function authCallbackUrl(next: "onboarding" | "reset-password") {
  return Linking.createURL("auth/callback", { queryParams: { next } });
}

export function validateEmail(email: string): string | undefined {
  if (!email.trim()) return "Enter your email address.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return "Enter a valid email address.";
  }
  return undefined;
}

export function validatePassword(password: string): string | undefined {
  if (!password) return "Enter your password.";
  if (password.length < 8) return "Use at least 8 characters.";
  return undefined;
}

export function getFriendlyAuthError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  const normalized = message.toLowerCase();

  if (normalized.includes("invalid login credentials")) {
    return "That email and password don't match. Check them and try again.";
  }
  if (normalized.includes("email not confirmed")) {
    return "Please confirm your email using the link we sent before signing in.";
  }
  if (normalized.includes("already registered") || normalized.includes("already been registered")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (normalized.includes("rate limit") || normalized.includes("too many requests")) {
    return "Too many attempts just now. Wait a little and try again.";
  }
  if (normalized.includes("network") || normalized.includes("fetch")) {
    return "We couldn't reach the account service. Check your connection and try again.";
  }
  return message || "Something went wrong. Please try again.";
}

export async function signUp(
  fullName: string,
  email: string,
  password: string,
): Promise<{ user: User | null; needsEmailConfirmation: boolean }> {
  const client = requireSupabase();
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { full_name: fullName.trim() },
      emailRedirectTo: authCallbackUrl("onboarding"),
    },
  });
  if (error) throw error;
  return { user: data.user, needsEmailConfirmation: !data.session };
}

export async function signIn(email: string, password: string): Promise<User> {
  const client = requireSupabase();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  if (!data.user) throw new Error("We couldn't load your account. Please try again.");
  return data.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: authCallbackUrl("reset-password"),
  });
  if (error) throw error;
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await requireSupabase().auth.updateUser({ password });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const client = requireSupabase();
  const { data, error: sessionError } = await client.auth.getSession();
  if (sessionError) throw sessionError;
  if (data.session) {
    await removeCurrentDevicePushRegistration(data.session.access_token, data.session.user.id);
  }
  const { error } = await client.auth.signOut();
  if (error) throw error;
}
