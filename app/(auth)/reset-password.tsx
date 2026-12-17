import { useState } from "react";
import { router } from "expo-router";
import { StyleSheet, Text } from "react-native";
import { FormField, MessageBox, NemoMark, PageShell, PrimaryButton } from "../../src/components/ui";
import { getFriendlyAuthError, updatePassword, validatePassword } from "../../src/lib/auth";
import { theme } from "../../src/theme";

export default function ResetPasswordScreen() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState(false);

  async function handleSubmit() {
    const validationError = validatePassword(password);
    if (validationError) {
      setFieldError(validationError);
      return;
    }
    if (password !== confirmPassword) {
      setFieldError("Those passwords don't match.");
      return;
    }
    setFieldError("");
    setError("");
    setLoading(true);
    try {
      await updatePassword(password);
      setUpdated(true);
    } catch (submitError) {
      setError(getFriendlyAuthError(submitError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <PageShell>
      <NemoMark />
      <Text style={styles.title}>{updated ? "Password updated." : "Choose a new password"}</Text>
      <Text style={styles.subtitle}>
        {updated ? "Your account is secure with the new password." : "Choose a strong password you haven't used here before."}
      </Text>
      {error ? <MessageBox tone="error">{error}</MessageBox> : null}
      {updated ? (
        <PrimaryButton label="Continue to Nemo" onPress={() => router.replace("/onboarding")} />
      ) : (
        <>
          <FormField
            label="New password"
            value={password}
            onChangeText={setPassword}
            error={fieldError}
            placeholder="At least 8 characters"
            secureTextEntry
            autoComplete="new-password"
          />
          <FormField
            label="Confirm new password"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Enter your new password again"
            secureTextEntry
            autoComplete="new-password"
          />
          <PrimaryButton label="Update password" onPress={handleSubmit} loading={loading} />
        </>
      )}
    </PageShell>
  );
}

const styles = StyleSheet.create({
  title: { color: theme.colors.text, fontSize: 27, fontWeight: "800", textAlign: "center", marginTop: 12 },
  subtitle: { color: theme.colors.muted, fontSize: 14, lineHeight: 21, textAlign: "center", marginTop: 9, marginBottom: 24 },
});
