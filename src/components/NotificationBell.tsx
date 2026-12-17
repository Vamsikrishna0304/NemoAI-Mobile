import { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAuth } from "../context/AuthContext";
import { listNotifications } from "../lib/notifications";
import { theme } from "../theme";

export function NotificationBell() {
  const { session, user } = useAuth();
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    if (!user || !session?.access_token) {
      setUnreadCount(0);
      setUnavailable(false);
      return () => { active = false; };
    }
    void listNotifications(session.access_token, { limit: 1 })
      .then((result) => {
        if (!active) return;
        setUnreadCount(result.unreadCount);
        setUnavailable(false);
      })
      .catch(() => {
        if (!active) return;
        setUnavailable(true);
      });
    return () => { active = false; };
  }, [session?.access_token, user]));

  const label = unavailable
    ? "Open notifications. Notification status is unavailable."
    : unreadCount
      ? `Open notifications. ${unreadCount} unread.`
      : "Open notifications";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => router.push("/notifications")}
      style={styles.button}
    >
      <View style={styles.bellIcon} accessibilityElementsHidden>
        <View style={styles.bellDome} />
        <View style={styles.bellBase} />
        <View style={styles.bellClapper} />
      </View>
      {unavailable ? (
        <View style={styles.errorBadge}><Text style={styles.errorText}>!</Text></View>
      ) : unreadCount ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{unreadCount > 99 ? "99+" : unreadCount}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 14,
    backgroundColor: theme.colors.panel,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  bellIcon: { alignItems: "center", justifyContent: "center", paddingTop: 2 },
  bellDome: {
    width: 15,
    height: 13,
    borderWidth: 2,
    borderBottomWidth: 0,
    borderColor: theme.colors.mint,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
  },
  bellBase: { width: 20, height: 3, borderRadius: 2, backgroundColor: theme.colors.mint },
  bellClapper: { width: 4, height: 4, borderRadius: 2, backgroundColor: theme.colors.mint, marginTop: 2 },
  badge: {
    position: "absolute",
    top: -4,
    right: -5,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
    backgroundColor: "#E85C66",
    borderWidth: 1,
    borderColor: theme.colors.background,
  },
  badgeText: { color: "#FFFFFF", fontSize: 9, fontWeight: "800" },
  errorBadge: {
    position: "absolute",
    top: -4,
    right: -4,
    width: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
    backgroundColor: "#E85C66",
  },
  errorText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
});
