import { useState } from "react";
import { router } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MessageBox, PrimaryButton } from "../../src/components/ui";
import { useAuth } from "../../src/context/AuthContext";
import { getFriendlyAuthError, signOut } from "../../src/lib/auth";
import { isSupabaseConfigured } from "../../src/lib/supabase";
import { theme } from "../../src/theme";

export default function ProfileScreen() {
  const { user, isReady } = useAuth();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setError("");
    setLoading(true);
    try {
      await signOut();
      router.replace("/");
    } catch (signOutError) {
      setError(getFriendlyAuthError(signOutError));
    } finally {
      setLoading(false);
    }
  }

  if (!isReady) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <Text style={styles.text}>Loading your account…</Text>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.eyebrow}>ACCOUNT</Text>
          <Text style={styles.title}>Your profile</Text>
          <Text style={styles.text}>Sign in to continue your private financial profile and onboarding.</Text>
          <PrimaryButton label="Sign in" onPress={() => router.push("/(auth)/login")} disabled={!isSupabaseConfigured} />
          {!isSupabaseConfigured && <MessageBox tone="error">Connect Supabase to enable accounts.</MessageBox>}
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.card}>
          <Text style={styles.eyebrow}>ACCOUNT</Text>
          <Text style={styles.title}>Your profile</Text>
          <Text style={styles.text}>{user.user_metadata?.full_name || "Nemo member"}</Text>
          <Text style={styles.email}>{user.email}</Text>
        </View>
        {error ? <MessageBox tone="error">{error}</MessageBox> : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/onboarding?edit=1")}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryText}>View or edit financial profile</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push("/notifications")} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>Notification centre</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push("/notification-settings")} style={styles.secondaryButton}>
          <Text style={styles.secondaryText}>Notification preferences</Text>
        </Pressable>
        <PrimaryButton label="Sign out" onPress={() => void handleSignOut()} loading={loading} />
        <Text style={styles.privacy}>Your financial details are stored in your account and protected by row-level security.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.colors.background },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 28 },
  card: { backgroundColor: theme.colors.panel, borderRadius: 22, padding: 20, marginBottom: 18 },
  eyebrow: { color: theme.colors.mintText, fontSize: 10, letterSpacing: 1.8, fontWeight: "700" },
  title: { color: theme.colors.text, fontSize: 27, fontWeight: "800", marginTop: 10 },
  text: { color: theme.colors.muted, fontSize: 14, lineHeight: 22, marginTop: 14 },
  email: { color: theme.colors.subtle, fontSize: 13, marginTop: 6 },
  secondaryButton: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: 14, paddingVertical: 15, alignItems: "center", marginBottom: 8 },
  secondaryText: { color: theme.colors.mint, fontSize: 14, fontWeight: "700" },
  privacy: { color: theme.colors.subtle, fontSize: 11, lineHeight: 17, textAlign: "center", marginTop: 18 },
});
