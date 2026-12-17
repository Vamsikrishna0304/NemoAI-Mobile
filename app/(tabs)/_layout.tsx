import { Tabs } from "expo-router";
import { Text } from "react-native";

function TabIcon({ glyph, focused }: { glyph: string; focused: boolean }) {
  return <Text style={{ color: focused ? "#9BE7D8" : "#789099", fontSize: 19, fontWeight: "700" }}>{glyph}</Text>;
}

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarStyle: { backgroundColor: "#0D1D29", borderTopColor: "#203541", paddingTop: 6, paddingBottom: 4 },
      tabBarActiveTintColor: "#9BE7D8",
      tabBarInactiveTintColor: "#789099",
      tabBarLabelStyle: { fontSize: 10, fontWeight: "600", marginBottom: 4 }
    }}>
      <Tabs.Screen name="home" options={{ title: "Home", tabBarIcon: ({ focused }) => <TabIcon glyph="⌂" focused={focused} /> }} />
      <Tabs.Screen name="activity" options={{ title: "Activity", tabBarIcon: ({ focused }) => <TabIcon glyph="↕" focused={focused} /> }} />
      <Tabs.Screen name="insights" options={{ title: "Insights", tabBarIcon: ({ focused }) => <TabIcon glyph="◈" focused={focused} /> }} />
      <Tabs.Screen name="budgets" options={{ href: null }} />
      <Tabs.Screen name="nemo" options={{ title: "Nemo", tabBarIcon: ({ focused }) => <TabIcon glyph="✦" focused={focused} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ focused }) => <TabIcon glyph="○" focused={focused} /> }} />
    </Tabs>
  );
}
