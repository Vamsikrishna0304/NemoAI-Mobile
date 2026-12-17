import type { ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type TextInputProps,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { theme } from "../theme";

export function PageShell({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.page}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function NemoMark({ compact = false }: { compact?: boolean }) {
  return (
    <View style={[styles.mascot, compact && styles.mascotCompact]}>
      <Text style={[styles.mascotFace, compact && styles.mascotFaceCompact]}>◕‿◕</Text>
      {!compact && <Text style={styles.mascotCaption}>N E M O</Text>}
    </View>
  );
}

export function FormField({
  label,
  value,
  onChangeText,
  error,
  optional = false,
  keyboardType = "default",
  multiline = false,
  ...inputProps
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  optional?: boolean;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
} & Omit<TextInputProps, "value" | "onChangeText" | "keyboardType" | "multiline">) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>
        {label}{" "}
        <Text style={optional ? styles.optional : styles.required}>
          {optional ? "OPTIONAL" : "REQUIRED"}
        </Text>
      </Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        multiline={multiline}
        placeholderTextColor={theme.colors.subtle}
        selectionColor={theme.colors.mint}
        style={[styles.input, multiline && styles.multiline, error && styles.inputError]}
        {...inputProps}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function ChoiceField({
  label,
  value,
  options,
  onChange,
  error,
  optional = false,
}: {
  label: string;
  value: string;
  options: readonly { label: string; value: string }[];
  onChange: (value: string) => void;
  error?: string;
  optional?: boolean;
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>
        {label}{" "}
        <Text style={optional ? styles.optional : styles.required}>
          {optional ? "OPTIONAL" : "REQUIRED"}
        </Text>
      </Text>
      <View style={styles.options}>
        {options.map((option) => {
          const selected = value === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(option.value)}
              style={[styles.option, selected && styles.optionSelected]}
            >
              <Text style={[styles.optionText, selected && styles.optionTextSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        pressed && !loading && styles.buttonPressed,
        (disabled || loading) && styles.buttonDisabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={theme.colors.background} />
      ) : (
        <Text style={styles.primaryButtonText}>{label}</Text>
      )}
    </Pressable>
  );
}

export function MessageBox({
  children,
  tone = "info",
}: {
  children: ReactNode;
  tone?: "info" | "error" | "success";
}) {
  return (
    <View
      accessibilityRole={tone === "error" ? "alert" : "summary"}
      style={[
        styles.message,
        tone === "error" && styles.messageError,
        tone === "success" && styles.messageSuccess,
      ]}
    >
      <Text style={styles.messageText}>{children}</Text>
    </View>
  );
}

export function SectionCard({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}

export function StepProgress({
  current,
  total,
  label,
}: {
  current: number;
  total: number;
  label: string;
}) {
  return (
    <View accessibilityLabel={`Step ${current} of ${total}: ${label}`}>
      <View style={styles.progressLabels}>
        <Text style={styles.progressText}>STEP {current} OF {total}</Text>
        <Text style={styles.progressText}>{label}</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressValue, { width: `${(current / total) * 100}%` }]} />
      </View>
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: theme.colors.background },
  keyboard: { flex: 1 },
  page: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 16, paddingBottom: 36 },
  mascot: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: theme.colors.mintSoft,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginBottom: 18,
  },
  mascotCompact: { width: 46, height: 46, borderRadius: 23, marginBottom: 0 },
  mascotFace: { color: "#123B43", fontSize: 24, fontWeight: "700" },
  mascotFaceCompact: { fontSize: 17 },
  mascotCaption: { color: "#23616A", fontSize: 6, letterSpacing: 1.6, marginTop: 2, fontWeight: "800" },
  fieldGroup: { marginBottom: 18 },
  fieldLabel: { color: theme.colors.text, fontSize: 13, fontWeight: "700", marginBottom: 8 },
  optional: { color: theme.colors.subtle, fontSize: 9, letterSpacing: 1, fontWeight: "700" },
  required: { color: theme.colors.mintText, fontSize: 9, letterSpacing: 1, fontWeight: "700" },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.panel,
    borderRadius: 14,
    color: theme.colors.text,
    paddingHorizontal: 15,
    paddingVertical: 13,
    fontSize: 15,
  },
  inputError: { borderColor: theme.colors.danger },
  multiline: { minHeight: 110, textAlignVertical: "top" },
  fieldError: { color: theme.colors.danger, fontSize: 12, marginTop: 6, lineHeight: 17 },
  options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.panel,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: 20,
  },
  optionSelected: { backgroundColor: theme.colors.mint, borderColor: theme.colors.mint },
  optionText: { color: theme.colors.muted, fontSize: 13, fontWeight: "600" },
  optionTextSelected: { color: theme.colors.background },
  primaryButton: {
    minHeight: 54,
    borderRadius: 15,
    backgroundColor: theme.colors.mint,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    marginTop: 8,
  },
  primaryButtonText: { color: theme.colors.background, fontSize: 15, fontWeight: "800" },
  buttonPressed: { opacity: 0.84 },
  buttonDisabled: { opacity: 0.55 },
  message: {
    backgroundColor: theme.colors.panelRaised,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 13,
    marginBottom: 16,
  },
  messageError: { backgroundColor: theme.colors.dangerBackground, borderColor: "#75434C" },
  messageSuccess: { borderColor: "#377767" },
  messageText: { color: theme.colors.text, fontSize: 13, lineHeight: 19 },
  card: { backgroundColor: theme.colors.panel, borderRadius: 20, padding: 18, marginBottom: 18 },
  progressLabels: { flexDirection: "row", justifyContent: "space-between", marginBottom: 9 },
  progressText: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1 },
  progressTrack: { height: 5, borderRadius: 4, backgroundColor: theme.colors.panelRaised, overflow: "hidden" },
  progressValue: { height: "100%", borderRadius: 4, backgroundColor: theme.colors.mint },
  label: { color: theme.colors.muted, fontSize: 13, lineHeight: 19 },
});
