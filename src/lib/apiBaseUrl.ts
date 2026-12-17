function isPrivateIpv4(hostname: string) {
  const octets = hostname.split(".").map(Number);
  if (octets.length !== 4 || octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false;
  }
  const [first, second] = octets;
  return first === 10 ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 100 && second >= 64 && second <= 127);
}

function isLoopbackUrl(value: string) {
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    return hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname === "::1" || hostname.startsWith("127.");
  } catch {
    return false;
  }
}

function getExpoLanHost(hostUri: string | null | undefined) {
  if (!hostUri) return null;
  try {
    const parsed = new URL(hostUri.includes("://") ? hostUri : `http://${hostUri}`);
    return isPrivateIpv4(parsed.hostname) ? parsed.hostname : null;
  } catch {
    return null;
  }
}

export function resolveMobileApiBaseUrl(
  configuredUrl: string | undefined,
  expoHostUri: string | null | undefined,
  isDevelopment: boolean,
) {
  const configured = configuredUrl?.trim().replace(/\/+$/, "");
  const lanHost = isDevelopment ? getExpoLanHost(expoHostUri) : null;

  if (configured && !(isDevelopment && isLoopbackUrl(configured))) return configured;
  if (lanHost) {
    if (!configured) return `http://${lanHost}:4000`;
    const parsed = new URL(configured);
    parsed.hostname = lanHost;
    return parsed.toString().replace(/\/+$/, "");
  }
  if (configured) return configured;
  throw new Error(
    "Set EXPO_PUBLIC_API_URL to your backend URL. For Android Expo Go, use your computer's LAN IP instead of localhost.",
  );
}

export function getMobileApiBaseUrl(configuredUrl: string | undefined, isDevelopment: boolean) {
  let expoHostUri: string | undefined;
  if (isDevelopment) {
    const expoConstants = require("expo-constants") as {
      default?: { expoConfig?: { hostUri?: string } | null };
    };
    expoHostUri = expoConstants.default?.expoConfig?.hostUri;
  }
  return resolveMobileApiBaseUrl(configuredUrl, expoHostUri, isDevelopment);
}
