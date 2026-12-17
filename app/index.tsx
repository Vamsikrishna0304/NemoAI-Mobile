import { useEffect } from "react";
import { router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NemoMascot } from "../src/components/NemoMascot";
import { useAuth } from "../src/context/AuthContext";
import { loadCloudDraft } from "../src/lib/onboarding";
import { theme } from "../src/theme";

export default function WelcomeScreen() {
  const { user, isReady, authError } = useAuth();

  useEffect(() => {
    if (!isReady || !user) return;
    let active = true;
    void loadCloudDraft(user)
      .then((draft) => {
        if (active) router.replace(draft?.completed ? "/(tabs)/home" : "/onboarding");
      })
      .catch(() => {
        if (active) router.replace("/onboarding");
      });
    return () => {
      active = false;
    };
  }, [isReady, user]);

  return (
    <LinearGradient colors={["#102D3B", "#07131F", "#07131F"]} style={styles.container}>
      <View style={styles.glow} />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.mascot}>
            <NemoMascot expression="happy" size={142} caption="N E M O" />
          </View>
          <Text style={styles.eyebrow}>YOUR PERSONAL FINANCE COMPANION</Text>
          <Text style={styles.title}>Make your money{`\n`}feel understood.</Text>
          <Text style={styles.subtitle}>
            A clearer view of your money, thoughtful insights, and a little help from Nemo.
          </Text>
          {authError ? <Text style={styles.authError}>{authError}</Text> : null}
          <Pressable accessibilityRole="button" style={styles.button} onPress={() => router.push("/(auth)/sign-up")}>
            <Text style={styles.buttonText}>Create your account</Text>
          </Pressable>
          <Pressable accessibilityRole="link" style={styles.loginButton} onPress={() => router.push("/(auth)/login")}>
            <Text style={styles.loginText}>I already have an account · Sign in</Text>
          </Pressable>
          <Text style={styles.footer}>Your finances. Your pace. Your clarity.</Text>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1, paddingHorizontal: 26 },
  glow: { position: "absolute", width: 260, height: 260, borderRadius: 130, backgroundColor: "#1A6970", opacity: 0.18, top: "16%", alignSelf: "center" },
  content: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingVertical: 24 },
  mascot: { width: 142, height: 158, alignItems: "center", justifyContent: "center", marginBottom: 30 },
  eyebrow: { color: "#80CDBF", fontSize: 10, letterSpacing: 2.3, fontWeight: "700", textAlign: "center" },
  title: { color: "#F2FAF8", fontSize: 36, lineHeight: 43, fontWeight: "800", textAlign: "center", marginTop: 18 },
  subtitle: { color: "#A8BBC0", fontSize: 15, lineHeight: 23, textAlign: "center", marginTop: 16, maxWidth: 310 },
  authError: { color: theme.colors.danger, fontSize: 12, lineHeight: 18, textAlign: "center", marginTop: 14, maxWidth: 310 },
  button: { backgroundColor: theme.colors.mint, paddingVertical: 16, paddingHorizontal: 40, borderRadius: 16, marginTop: 34, width: "100%", alignItems: "center" },
  buttonText: { color: "#0B252B", fontSize: 16, fontWeight: "800" },
  loginButton: { paddingVertical: 14, paddingHorizontal: 10, marginTop: 3 },
  loginText: { color: theme.colors.mint, fontSize: 13, fontWeight: "700" },
  footer: { color: "#6E898E", fontSize: 11, marginTop: 25, letterSpacing: 0.5 }
});
