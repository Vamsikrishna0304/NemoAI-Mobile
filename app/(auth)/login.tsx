import { useState } from "react";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FormField, MessageBox, NemoMark, PageShell, PrimaryButton } from "../../src/components/ui";
import { getFriendlyAuthError, signIn, validateEmail } from "../../src/lib/auth";
import { isSupabaseConfigured } from "../../src/lib/supabase";
import { theme } from "../../src/theme";

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    const nextErrors: Record<string, string> = {};
    const emailError = validateEmail(email);
    if (emailError) nextErrors.email = emailError;
    if (!password) nextErrors.password = "Enter your password.";
    setFieldErrors(nextErrors);
    setError("");
    if (Object.keys(nextErrors).length) return;

    setLoading(true);
    try {
      await signIn(email, password);
      router.replace("/onboarding");
    } catch (submitError) {
      setError(getFriendlyAuthError(submitError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageShell>
      <NemoMark />
      <Text style={styles.eyebrow}>WELCOME BACK</Text>
      <Text style={styles.title}>Sign in to Nemo</Text>
      <Text style={styles.subtitle}>Pick up where you left off. Your financial profile is private to you.</Text>
      {!isSupabaseConfigured && (
        <MessageBox tone="error">
          Supabase isn't connected yet. Add EXPO_PUBLIC_SUPABASE_URL and
          EXPO_PUBLIC_SUPABASE_ANON_KEY to mobile/.env, then restart Expo.
        </MessageBox>
      )}
      {error ? <MessageBox tone="error">{error}</MessageBox> : null}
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
        placeholder="Your password"
        secureTextEntry
        autoComplete="current-password"
      />
      <Pressable accessibilityRole="link" onPress={() => router.push("/(auth)/forgot-password")} style={styles.forgot}>
        <Text style={styles.link}>Forgot password?</Text>
      </Pressable>
      <PrimaryButton label="Sign in" onPress={handleSubmit} loading={loading} disabled={!isSupabaseConfigured} />
      <View style={styles.footer}>
        <Text style={styles.footerText}>New to Nemo?</Text>
        <Pressable accessibilityRole="link" onPress={() => router.push("/(auth)/sign-up")}>
          <Text style={styles.link}>Create account</Text>
        </Pressable>
      </View>
    </PageShell>
  );
}

const styles = StyleSheet.create({
  eyebrow: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1.7, textAlign: "center" },
  title: { color: theme.colors.text, fontSize: 29, fontWeight: "800", textAlign: "center", marginTop: 10 },
  subtitle: { color: theme.colors.muted, fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 9, marginBottom: 24 },
  forgot: { alignSelf: "flex-end", marginTop: -7, marginBottom: 12, paddingVertical: 4 },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 25 },
  footerText: { color: theme.colors.muted, fontSize: 13 },
  link: { color: theme.colors.mint, fontSize: 13, fontWeight: "800" },
});
