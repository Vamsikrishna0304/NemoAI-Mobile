import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import {
  MessageBox,
  PageShell,
  PrimaryButton,
  SectionCard,
  StepProgress,
} from "../../src/components/ui";
import { useAuth } from "../../src/context/AuthContext";
import { useStatementImport } from "../../src/context/StatementImportContext";
import {
  formatFileSize,
  getDocumentSize,
  uploadStatement,
  validatePdfSelection,
  type StatementUploadProgress,
} from "../../src/lib/statements";
import { theme } from "../../src/theme";

type SelectedPdf = {
  uri: string;
  name: string;
  mimeType: string | null;
  size: number | null;
  file?: Blob;
};

type UploadState = "idle" | "uploading" | "processing";

function apiConfigured() {
  return Boolean(process.env.EXPO_PUBLIC_API_URL?.trim());
}

export default function StatementUploadScreen() {
  const { session, user } = useAuth();
  const { beginReview, clearReview } = useStatementImport();
  const [selected, setSelected] = useState<SelectedPdf | null>(null);
  const [status, setStatus] = useState<UploadState>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [pickerLoading, setPickerLoading] = useState(false);
  const uploadRef = useRef<ReturnType<typeof uploadStatement> | null>(null);
  const cancelledRef = useRef(false);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      uploadRef.current?.cancel();
    };
  }, [user?.id]);

  async function choosePdf() {
    setError("");
    setPickerLoading(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/pdf",
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) {
        setError("No file was selected. Try again or enter transactions manually.");
        return;
      }
      const size = await getDocumentSize(asset);
      const validation = validatePdfSelection({
        name: asset.name,
        mimeType: asset.mimeType,
        size: size ?? undefined,
      });
      if (validation) {
        setSelected(null);
        setError(validation);
        return;
      }
      setSelected({
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType ?? null,
        size,
        file: asset.file,
      });
      clearReview();
    } catch (pickerError) {
      setError(pickerError instanceof Error ? pickerError.message : "The PDF picker could not be opened.");
    } finally {
      setPickerLoading(false);
    }
  }

  async function processPdf() {
    if (!selected || !session?.access_token) {
      setError("Sign in before processing a bank statement.");
      return;
    }
    if (!apiConfigured()) {
      setError("Set EXPO_PUBLIC_API_URL in mobile/.env and restart Expo to connect the statement processor.");
      return;
    }
    setError("");
    setProgress(null);
    cancelledRef.current = false;
    setStatus("uploading");
    try {
      const request = uploadStatement(selected, session.access_token, (next: StatementUploadProgress) => {
        setStatus(next.stage);
        setProgress(next.percent);
      });
      uploadRef.current = request;
      const result = await request.promise;
      beginReview(selected.name, result.transactions);
      setSelected(null);
      router.push("/statements/review");
    } catch (uploadError) {
      if (!cancelledRef.current) {
        setError(uploadError instanceof Error ? uploadError.message : "The statement could not be processed. Please retry.");
      }
    } finally {
      uploadRef.current = null;
      setStatus("idle");
      setProgress(null);
    }
  }

  function cancelProcessing() {
    cancelledRef.current = true;
    uploadRef.current?.cancel();
    uploadRef.current = null;
    setStatus("idle");
    setProgress(null);
    setError("");
  }

  return (
    <PageShell>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backText}>‹  Back to activity</Text>
      </Pressable>
      <Text style={styles.eyebrow}>OPTIONAL · PRIVATE PROCESSING</Text>
      <Text style={styles.title}>Upload a bank statement</Text>
      <Text style={styles.subtitle}>
        Nemo reads transaction rows so you can review them before anything is added to your account.
      </Text>
      <StepProgress current={1} total={2} label="Choose statement" />

      {!user ? (
        <MessageBox tone="info">
          Sign in to upload a statement. Manual transaction entry remains available from Activity.
        </MessageBox>
      ) : null}
      {!apiConfigured() ? (
        <MessageBox tone="error">
          The statement processor is not configured. Set EXPO_PUBLIC_API_URL in mobile/.env; you can still enter transactions manually.
        </MessageBox>
      ) : null}
      {error ? <MessageBox tone="error">{error}</MessageBox> : null}

      <SectionCard>
        <Text style={styles.cardTitle}>Choose a PDF</Text>
        <Text style={styles.cardText}>Maximum file size: 10 MB. Files are processed in memory and discarded after extraction.</Text>
        <View style={styles.actionButton}>
          <PrimaryButton
            label={selected ? "Choose a different PDF" : "Choose PDF"}
            onPress={() => void choosePdf()}
            loading={pickerLoading}
            disabled={!user || status !== "idle"}
          />
        </View>
        {selected ? (
          <View style={styles.fileCard}>
            <Text style={styles.fileName}>{selected.name}</Text>
            <Text style={styles.fileSize}>{formatFileSize(selected.size)}</Text>
          </View>
        ) : null}
        {status !== "idle" ? (
          <View accessibilityRole="progressbar" style={styles.progressCard}>
            <ActivityIndicator color={theme.colors.mint} />
            <View style={styles.progressCopy}>
              <Text style={styles.progressTitle}>
                {status === "uploading" ? "Uploading securely…" : "Processing statement…"}
              </Text>
              <Text style={styles.progressText}>
                {status === "uploading" && progress !== null
                  ? `${progress}% uploaded`
                  : "This can take a little while for larger statements."}
              </Text>
            </View>
          </View>
        ) : null}
        {status === "idle" ? (
          <PrimaryButton
            label="Upload and review"
            onPress={() => void processPdf()}
            loading={false}
            disabled={!user || !selected || !apiConfigured()}
          />
        ) : (
          <Pressable accessibilityRole="button" onPress={cancelProcessing} style={styles.cancelButton}>
            <Text style={styles.cancelText}>Cancel processing</Text>
          </Pressable>
        )}
      </SectionCard>

      <View style={styles.instructionCard}>
        <Text style={styles.cardTitle}>Supported statement format</Text>
        <Text style={styles.cardText}>
          Use an unencrypted PDF with selectable text, full dates (YYYY-MM-DD, DD/MM/YYYY, or DD-MM-YYYY), descriptions, and clearly labeled Debit/Withdrawal and Credit/Deposit columns, or an amount marked Dr/Cr. A balance column is optional.
        </Text>
        <Text style={styles.cardText}>
          Scanned/image-only PDFs, password-protected files, partial-year dates, and layouts without clear debit/credit amounts are not supported. Rows that cannot be read confidently will be flagged for correction.
        </Text>
        <Text style={styles.cardText}>
          Expense categories use visible keyword rules. Unmatched descriptions are suggested as Other, and you can change any category during review.
        </Text>
      </View>

      <View style={styles.manualCard}>
        <Text style={styles.manualTitle}>No statement? That’s okay.</Text>
        <Text style={styles.cardText}>PDF upload is optional. Continue with manual income and expense entry whenever you like.</Text>
        <PrimaryButton
          label="Enter a transaction manually"
          onPress={() => router.replace("/transaction/form?type=expense")}
          disabled={!user}
        />
      </View>
    </PageShell>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: "flex-start", paddingVertical: 8, paddingRight: 12, marginBottom: 13 },
  backText: { color: theme.colors.mint, fontSize: 14, fontWeight: "700" },
  eyebrow: { color: theme.colors.mintText, fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  title: { color: theme.colors.text, fontSize: 27, fontWeight: "800", marginTop: 8 },
  subtitle: { color: theme.colors.muted, fontSize: 13, lineHeight: 20, marginTop: 8, marginBottom: 18 },
  cardTitle: { color: theme.colors.text, fontSize: 16, fontWeight: "800", marginBottom: 8 },
  cardText: { color: theme.colors.muted, fontSize: 12, lineHeight: 19, marginBottom: 10 },
  actionButton: { marginBottom: 7 },
  fileCard: { backgroundColor: theme.colors.panelRaised, borderRadius: 12, padding: 13, marginTop: 10, marginBottom: 5 },
  fileName: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  fileSize: { color: theme.colors.subtle, fontSize: 11, marginTop: 4 },
  progressCard: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 12, backgroundColor: theme.colors.panelRaised, marginTop: 12 },
  progressCopy: { flex: 1 },
  progressTitle: { color: theme.colors.text, fontSize: 13, fontWeight: "700" },
  progressText: { color: theme.colors.subtle, fontSize: 11, marginTop: 4 },
  cancelButton: { alignItems: "center", paddingVertical: 14 },
  cancelText: { color: "#FF9A9A", fontSize: 13, fontWeight: "700" },
  instructionCard: { backgroundColor: theme.colors.panel, borderRadius: 18, padding: 17, marginBottom: 15 },
  manualCard: { backgroundColor: theme.colors.panelRaised, borderRadius: 18, padding: 17, marginBottom: 12 },
  manualTitle: { color: theme.colors.text, fontSize: 15, fontWeight: "800", marginBottom: 6 },
});
