import { useState } from "react";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FormField, MessageBox, NemoMark, PageShell, PrimaryButton } from "../../src/components/ui";
import { getFriendlyAuthError, signUp, validateEmail, validatePassword } from "../../src/lib/auth";
import { isSupabaseConfigured } from "../../src/lib/supabase";
import { theme } from "../../src/theme";

export default function SignUpScreen() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);

  async function handleSubmit() {
    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) nextErrors.fullName = "Enter your name (at least 2 characters).";
    if (fullName.trim().length > 80) nextErrors.fullName = "Keep your name under 80 characters.";
    const emailError = validateEmail(email);
    const passwordError = validatePassword(password);
    if (emailError) nextErrors.email = emailError;
    if (passwordError) nextErrors.password = passwordError;
    setFieldErrors(nextErrors);
    setError("");
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      const result = await signUp(fullName, email, password);
      if (result.needsEmailConfirmation) {
        setConfirmationSent(true);
      } else {
        router.replace("/onboarding");
      }
    } catch (submitError) {
      setError(getFriendlyAuthError(submitError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageShell>
      <NemoMark />
      <Text style={styles.eyebrow}>A FRESH START, AT YOUR PACE</Text>
      <Text style={styles.title}>{confirmationSent ? "Check your inbox." : "Create your account"}</Text>
      <Text style={styles.subtitle}>
        {confirmationSent
          ? `We sent a confirmation link to ${email}. Open it to securely continue to your Nemo profile.`
          : "Your money journey starts with a little context. Your details stay yours."}
      </Text>

      {confirmationSent ? (
        <>
          <MessageBox tone="success">Your account is ready for email confirmation.</MessageBox>
          <PrimaryButton label="Go to sign in" onPress={() => router.replace("/(auth)/login")} />
        </>
      ) : (
        <>
          {!isSupabaseConfigured && (
            <MessageBox tone="error">
              Supabase isn't connected yet. Add EXPO_PUBLIC_SUPABASE_URL and
              EXPO_PUBLIC_SUPABASE_ANON_KEY to mobile/.env, then restart Expo.
            </MessageBox>
          )}
          {error ? <MessageBox tone="error">{error}</MessageBox> : null}
          <FormField
            label="Your name"
            value={fullName}
            onChangeText={setFullName}
            error={fieldErrors.fullName}
            placeholder="How should Nemo address you?"
            autoCapitalize="words"
            autoComplete="name"
          />
          <FormField
            label="Email"
            value={email}
            onChangeText={setEmail}
            error={fieldErrors.email}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          <FormField
            label="Password"
            value={password}
            onChangeText={setPassword}
            error={fieldErrors.password}
            placeholder="At least 8 characters"
            secureTextEntry
            autoComplete="new-password"
          />
          <PrimaryButton label="Create account" onPress={handleSubmit} loading={loading} disabled={!isSupabaseConfigured} />
        </>
      )}

      <View style={styles.footer}>
        <Text style={styles.footerText}>Already have an account?</Text>
        <Pressable accessibilityRole="link" onPress={() => router.push("/(auth)/login")}>
          <Text style={styles.link}>Sign in</Text>
        </Pressable>
      </View>
    </PageShell>
  );
}

const styles = StyleSheet.create({
  eyebrow: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1.7, textAlign: "center" },
  title: { color: theme.colors.text, fontSize: 29, fontWeight: "800", textAlign: "center", marginTop: 10 },
  subtitle: { color: theme.colors.muted, fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 9, marginBottom: 24 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 25 },
  footerText: { color: theme.colors.muted, fontSize: 13 },
  link: { color: theme.colors.mint, fontSize: 13, fontWeight: "800" },
});
