import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { MessageBox, NemoMark, PageShell, PrimaryButton } from "../../src/components/ui";
import { getFriendlyAuthError } from "../../src/lib/auth";
import { requireSupabase } from "../../src/lib/supabase";
import { theme } from "../../src/theme";

export default function AuthCallbackScreen() {
  const params = useLocalSearchParams<{ code?: string; next?: string; error_description?: string }>();
  const [error, setError] = useState("");
  const processedCode = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    const code = Array.isArray(params.code) ? params.code[0] : params.code;
    const next = Array.isArray(params.next) ? params.next[0] : params.next;

    async function completeSignIn() {
      if (params.error_description) {
        setError(params.error_description);
        return;
      }
      if (!code) {
        setError("This sign-in link is missing or has expired. Request a fresh link and try again.");
        return;
      }
      if (processedCode.current === code) return;
      processedCode.current = code;
      try {
        const { error: exchangeError } = await requireSupabase().auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
        if (active) {
          router.replace(next === "reset-password" ? "/(auth)/reset-password" : "/onboarding");
        }
      } catch (callbackError) {
        if (active) setError(getFriendlyAuthError(callbackError));
      }
    }

    void completeSignIn();
    return () => {
      active = false;
    };
  }, [params.code, params.error_description, params.next]);

  return (
    <PageShell>
      <NemoMark />
      <Text style={styles.title}>{error ? "We couldn't verify that link." : "Securing your sign-in…"}</Text>
      {error ? (
        <>
          <MessageBox tone="error">{error}</MessageBox>
          <PrimaryButton label="Back to sign in" onPress={() => router.replace("/(auth)/login")} />
        </>
      ) : (
        <ActivityIndicator color={theme.colors.mint} size="large" style={styles.spinner} />
      )}
    </PageShell>
  );
}

const styles = StyleSheet.create({
  title: { color: theme.colors.text, fontSize: 24, fontWeight: "800", textAlign: "center", marginTop: 16, marginBottom: 22 },
  spinner: { marginTop: 20 },
});
