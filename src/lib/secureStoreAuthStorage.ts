import type { SecureStoreOptions } from "expo-secure-store";

type SecureStoreAdapter = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string, options?: SecureStoreOptions): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

type SessionChunks = { version: string; count: number };

export const SUPABASE_AUTH_STORAGE_KEY = "nemo-auth-session";

const secureChunkBytes = 1500;
const maxSessionChunks = 64;

function utf8Size(value: string) {
  const codePoint = value.codePointAt(0) ?? 0;
  if (codePoint <= 0x7f) return 1;
  if (codePoint <= 0x7ff) return 2;
  if (codePoint <= 0xffff) return 3;
  return 4;
}

function splitUtf8(value: string) {
  const chunks: string[] = [];
  let chunk = "";
  let bytes = 0;
  for (const character of value) {
    const size = utf8Size(character);
    if (bytes + size > secureChunkBytes) {
      chunks.push(chunk);
      chunk = "";
      bytes = 0;
    }
    chunk += character;
    bytes += size;
  }
  if (chunk) chunks.push(chunk);
  return chunks;
}

function parseSessionChunks(value: string): SessionChunks {
  const parsed = JSON.parse(value) as Partial<SessionChunks>;
  if (
    typeof parsed.version !== "string" ||
    !/^[a-zA-Z0-9]+$/.test(parsed.version) ||
    !Number.isInteger(parsed.count) ||
    (parsed.count ?? -1) < 0 ||
    (parsed.count ?? maxSessionChunks + 1) > maxSessionChunks
  ) {
    throw new Error("The saved sign-in session is invalid. Sign in again to continue.");
  }
  return parsed as SessionChunks;
}

export function createSecureStoreAuthStorage(
  secureStore: SecureStoreAdapter,
  nativeStorageOptions?: SecureStoreOptions,
) {
  function getSafeKey(key: string) {
    return key.replace(/[^a-zA-Z0-9._-]/g, "_") || "session";
  }

  return {
    async getItem(key: string) {
      const safeKey = getSafeKey(key);
      const metadata = await secureStore.getItemAsync(`nemo-auth-${safeKey}-meta`);
      if (!metadata) return null;
      const { version, count } = parseSessionChunks(metadata);
      const chunks = await Promise.all(
        Array.from({ length: count }, (_, index) =>
          secureStore.getItemAsync(`nemo-auth-${safeKey}-${version}-${index}`),
        ),
      );
      if (chunks.some((chunk) => chunk === null)) {
        throw new Error("The saved sign-in session is incomplete. Sign in again to continue.");
      }
      return chunks.join("");
    },
    async setItem(key: string, value: string) {
      const safeKey = getSafeKey(key);
      const metadataKey = `nemo-auth-${safeKey}-meta`;
      const previousMetadata = await secureStore.getItemAsync(metadataKey);
      const previous = previousMetadata ? parseSessionChunks(previousMetadata) : null;
      const version = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      const chunks = splitUtf8(value);
      if (chunks.length > maxSessionChunks) {
        throw new Error("The saved sign-in session is too large to store securely.");
      }
      try {
        await Promise.all(chunks.map((chunk, index) =>
          secureStore.setItemAsync(
            `nemo-auth-${safeKey}-${version}-${index}`,
            chunk,
            nativeStorageOptions,
          ),
        ));
        await secureStore.setItemAsync(
          metadataKey,
          JSON.stringify({ version, count: chunks.length }),
          nativeStorageOptions,
        );
      } catch (error) {
        await Promise.all(chunks.map((_, index) =>
          secureStore.deleteItemAsync(`nemo-auth-${safeKey}-${version}-${index}`),
        ));
        throw error;
      }
      if (previous) {
        await Promise.all(Array.from({ length: previous.count }, (_, index) =>
          secureStore.deleteItemAsync(`nemo-auth-${safeKey}-${previous.version}-${index}`),
        ));
      }
    },
    async removeItem(key: string) {
      const safeKey = getSafeKey(key);
      const metadataKey = `nemo-auth-${safeKey}-meta`;
      const metadata = await secureStore.getItemAsync(metadataKey);
      if (metadata) {
        const { version, count } = parseSessionChunks(metadata);
        await Promise.all(Array.from({ length: count }, (_, index) =>
          secureStore.deleteItemAsync(`nemo-auth-${safeKey}-${version}-${index}`),
        ));
      }
      await secureStore.deleteItemAsync(metadataKey);
    },
  };
}
