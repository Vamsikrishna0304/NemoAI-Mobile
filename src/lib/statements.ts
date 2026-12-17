import type { DocumentPickerAsset } from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";
import { expenseCategories } from "../types/transaction.ts";
import type { ParsedStatementTransaction } from "../types/statement.ts";
export { formatFileSize, maximumStatementBytes, validatePdfSelection } from "./statementValidation.ts";
const requestTimeoutMs = 120_000;

export type StatementUploadProgress = {
  stage: "uploading" | "processing";
  percent: number | null;
};

export type StatementParseResponse = {
  pages: number;
  transactions: ParsedStatementTransaction[];
};

export type StatementPdfFile = {
  uri: string;
  name: string;
  mimeType?: string | null;
  file?: Blob;
};

export async function getDocumentSize(asset: DocumentPickerAsset): Promise<number | null> {
  if (typeof asset.size === "number") return asset.size;
  if (Platform.OS === "web" && asset.file) return asset.file.size;
  const info = await FileSystem.getInfoAsync(asset.uri);
  return info.exists && "size" in info && typeof info.size === "number" ? info.size : null;
}

function isParsedRow(value: unknown): value is ParsedStatementTransaction {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  const isNullableNumber = (number: unknown) =>
    number === null || (typeof number === "number" && Number.isFinite(number));
  const validCategory = row.category === null ||
    (typeof row.category === "string" && (expenseCategories as readonly string[]).includes(row.category));
  return (row.date === null || typeof row.date === "string") &&
    typeof row.description === "string" &&
    isNullableNumber(row.debitAmount) &&
    isNullableNumber(row.creditAmount) &&
    isNullableNumber(row.unclassifiedAmount) &&
    isNullableNumber(row.balance) &&
    (row.type === null || row.type === "income" || row.type === "expense") &&
    validCategory &&
    typeof row.needsReview === "boolean" &&
    Array.isArray(row.warnings) && row.warnings.every((warning) => typeof warning === "string") &&
    (row.fingerprint === null || typeof row.fingerprint === "string");
}

function parseResponse(value: unknown): StatementParseResponse | null {
  if (!value || typeof value !== "object") return null;
  const response = value as Record<string, unknown>;
  if (
    !Number.isInteger(response.pages) || (response.pages as number) < 1 ||
    !Array.isArray(response.transactions) ||
    response.transactions.length < 1 ||
    !response.transactions.every(isParsedRow)
  ) return null;
  return { pages: response.pages as number, transactions: response.transactions };
}

function responseMessage(value: unknown, fallback: string) {
  if (value && typeof value === "object" && "error" in value &&
      typeof value.error === "string" && value.error.length < 300) return value.error;
  return fallback;
}

export function uploadStatement(
  asset: StatementPdfFile,
  accessToken: string,
  onProgress: (progress: StatementUploadProgress) => void,
) {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");
  if (!apiUrl) {
    return {
      promise: Promise.reject(new Error("Set EXPO_PUBLIC_API_URL in mobile/.env and restart Expo.")),
      cancel: () => undefined,
    };
  }
  let xhr: XMLHttpRequest | null = new XMLHttpRequest();
  const promise = new Promise<StatementParseResponse>((resolve, reject) => {
    const request = xhr;
    if (!request) {
      reject(new Error("The upload could not be started."));
      return;
    }

    request.open(
      "POST",
      `${apiUrl}/api/statements/parse`,
    );
    request.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    request.timeout = requestTimeoutMs;
    request.upload.onload = () => onProgress({ stage: "processing", percent: 100 });
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.loaded >= event.total) {
        onProgress({ stage: "processing", percent: 100 });
      } else {
        onProgress({
          stage: "uploading",
          percent: event.lengthComputable ? Math.floor((event.loaded / event.total) * 100) : null,
        });
      }
    };
    request.onload = () => {
      let payload: unknown;
      try {
        payload = JSON.parse(request.responseText);
      } catch {
        reject(new Error("The server returned an unreadable response. Please retry."));
        return;
      }
      if (request.status < 200 || request.status >= 300) {
        reject(new Error(responseMessage(payload, "The statement could not be processed. Please retry.")));
        return;
      }
      const parsed = parseResponse(payload);
      if (!parsed) {
        reject(new Error("The processing response was incomplete. Please retry."));
        return;
      }
      resolve(parsed);
    };
    request.onerror = () => reject(new Error("The upload failed. Check your connection and retry."));
    request.ontimeout = () => reject(new Error("Processing took too long. Retry or enter transactions manually."));
    request.onabort = () => reject(new Error("Upload cancelled."));

    const formData = new FormData();
    if (asset.file) {
      formData.append("statement", asset.file, asset.name);
    } else {
      const filePart = {
        uri: asset.uri,
        name: asset.name,
        type: asset.mimeType ?? "application/pdf",
      };
      formData.append("statement", filePart as unknown as Blob);
    }
    request.send(formData);
  });

  return {
    promise,
    cancel: () => {
      xhr?.abort();
      xhr = null;
    },
  };
}
