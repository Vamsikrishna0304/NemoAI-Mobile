import { useState } from "react";
import { router } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { FormField, MessageBox, NemoMark, PageShell, PrimaryButton } from "../../src/components/ui";
import { getFriendlyAuthError, sendPasswordReset, validateEmail } from "../../src/lib/auth";
import { isSupabaseConfigured } from "../../src/lib/supabase";
import { theme } from "../../src/theme";

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit() {
    const validationError = validateEmail(email);
    setFieldError(validationError || "");
    setError("");
    if (validationError) return;
    setLoading(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (submitError) {
      setError(getFriendlyAuthError(submitError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageShell>
      <NemoMark />
      <Text style={styles.eyebrow}>ACCOUNT RECOVERY</Text>
      <Text style={styles.title}>{sent ? "Check your inbox." : "Reset your password"}</Text>
      <Text style={styles.subtitle}>
        {sent
          ? `If an account exists for ${email}, a secure reset link is on its way.`
          : "We'll email you a secure link to choose a new password."}
      </Text>
      {!isSupabaseConfigured && (
        <MessageBox tone="error">
          Supabase isn't connected yet. Add EXPO_PUBLIC_SUPABASE_URL and
          EXPO_PUBLIC_SUPABASE_ANON_KEY to mobile/.env, then restart Expo.
        </MessageBox>
      )}
      {error ? <MessageBox tone="error">{error}</MessageBox> : null}
      {sent ? (
        <PrimaryButton label="Back to sign in" onPress={() => router.replace("/(auth)/login")} />
      ) : (
        <>
          <FormField
            label="Email"
            value={email}
            onChangeText={setEmail}
            error={fieldError}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
          />
          <PrimaryButton label="Send reset link" onPress={handleSubmit} loading={loading} disabled={!isSupabaseConfigured} />
        </>
      )}
    </PageShell>
  );
}

const styles = StyleSheet.create({
  eyebrow: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1.7, textAlign: "center" },
  title: { color: theme.colors.text, fontSize: 29, fontWeight: "800", textAlign: "center", marginTop: 10 },
  subtitle: { color: theme.colors.muted, fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 9, marginBottom: 24 },
});
