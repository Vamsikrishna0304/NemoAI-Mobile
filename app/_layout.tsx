import { useEffect, useRef } from "react";
import { router, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { AuthProvider, useAuth } from "../src/context/AuthContext";
import { FinancialDataProvider } from "../src/context/FinancialDataContext";
import { StatementImportProvider } from "../src/context/StatementImportContext";
import { markNotificationRead } from "../src/lib/notifications";
import { getNotificationNavigation } from "../src/lib/notificationPresentation";

if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

function NotificationResponseHandler() {
  const { isReady, session, user } = useAuth();
  const lastHandledId = useRef<string | null>(null);

  useEffect(() => {
    if (!isReady || Platform.OS === "web") return;
    let active = true;

    const handleResponse = (response: Notifications.NotificationResponse) => {
      if (!active) return;
      const data = response.notification.request.content.data ?? {};
      const notificationId = data.notificationId;
      if (typeof notificationId === "string" && lastHandledId.current === notificationId) return;
      if (typeof notificationId === "string") {
        lastHandledId.current = notificationId;
        if (session?.access_token && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(notificationId)) {
          void markNotificationRead(session.access_token, notificationId).catch(() => {
            console.warn("A tapped notification could not be marked as read.");
          });
        }
      }
      if (!user) {
        router.push("/(auth)/login");
        return;
      }
      const target = getNotificationNavigation(data);
      if (!target) return;
      switch (target.screen) {
        case "insights":
          router.push("/(tabs)/insights");
          break;
        case "activity":
          router.push("/(tabs)/activity");
          break;
        case "goal":
          router.push({ pathname: "/goal/form", params: { id: target.id } });
          break;
      }
    };

    const subscription = Notifications.addNotificationResponseReceivedListener(handleResponse);
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) handleResponse(response);
        return Notifications.clearLastNotificationResponseAsync();
      })
      .catch(() => {
        console.warn("The last notification response could not be restored.");
      });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [isReady, session?.access_token, user]);

  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <FinancialDataProvider>
          <StatementImportProvider>
            <StatusBar style="light" />
            <NotificationResponseHandler />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#07131F" } }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="(auth)" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="auth/callback" options={{ animation: "fade" }} />
              <Stack.Screen name="onboarding" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
              <Stack.Screen name="transaction/form" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="transaction/[id]" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="goal/form" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="statements/upload" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="statements/review" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="notifications" options={{ animation: "slide_from_right" }} />
              <Stack.Screen name="notification-settings" options={{ animation: "slide_from_right" }} />
            </Stack>
          </StatementImportProvider>
        </FinancialDataProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
