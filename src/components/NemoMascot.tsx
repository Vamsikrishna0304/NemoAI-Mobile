import { useEffect, useRef } from "react";
import { Animated, Platform, StyleSheet, Text, View } from "react-native";
import { theme } from "../theme";

export type NemoExpression = "happy" | "thinking" | "encouraging" | "concerned" | "neutral";

const faces: Record<NemoExpression, string> = {
  happy: "◕‿◕",
  thinking: "◕_◕",
  encouraging: "◕ᴗ◕",
  concerned: "◕﹏◕",
  neutral: "◕‿◕",
};

const captions: Record<NemoExpression, string> = {
  happy: "HERE WITH YOU",
  thinking: "THINKING",
  encouraging: "ONE STEP AT A TIME",
  concerned: "LET'S LOOK TOGETHER",
  neutral: "N E M O",
};

export function NemoMascot({
  expression = "happy",
  size = 90,
  caption = captions[expression],
}: {
  expression?: NemoExpression;
  size?: number;
  caption?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const orbitSize = size * 0.9;

  useEffect(() => {
    Animated.sequence([
      Animated.spring(scale, { toValue: 1.06, useNativeDriver: Platform.OS !== "web", speed: 20 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: Platform.OS !== "web", speed: 16 }),
    ]).start();
  }, [expression, scale]);

  return (
    <Animated.View
      accessible
      accessibilityLabel={`Nemo is ${expression}`}
      style={[styles.mascot, { width: size, transform: [{ scale }] }]}
    >
      <View
        style={[
          styles.orbit,
          {
            width: orbitSize,
            height: orbitSize,
            borderRadius: orbitSize / 2,
          },
        ]}
      >
        <Text style={[styles.face, { fontSize: size * 0.29 }]}>{faces[expression]}</Text>
      </View>
      <Text style={[styles.caption, { fontSize: Math.max(7, size * 0.063) }]}>{caption}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  mascot: { alignItems: "center", justifyContent: "center" },
  orbit: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.mint,
    borderWidth: 3,
    borderColor: theme.colors.mintSoft,
  },
  face: { color: "#123B43", fontWeight: "800" },
  caption: { color: theme.colors.mintText, letterSpacing: 0.9, fontWeight: "800", marginTop: 5 },
});
