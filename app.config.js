const { isIP } = require("node:net");

function isLocalOrPrivateHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    return true;
  }

  if (isIP(host) === 4) {
    const [first, second] = host.split(".").map(Number);
    return first === 0 ||
      first === 10 ||
      first === 127 ||
      (first === 169 && second === 254) ||
      (first === 172 && second >= 16 && second <= 31) ||
      (first === 192 && second === 168) ||
      (first === 100 && second >= 64 && second <= 127);
  }

  if (isIP(host) === 6) {
    return host === "::" ||
      host === "::1" ||
      host.startsWith("fc") ||
      host.startsWith("fd") ||
      host.startsWith("fe80:") ||
      host.startsWith("::ffff:127.") ||
      host.startsWith("::ffff:10.") ||
      host.startsWith("::ffff:192.168.");
  }

  return false;
}

function validateProductionApiUrl(value) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Production builds require EXPO_PUBLIC_API_URL to point to a public HTTPS backend.");
  }

  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("Production builds require EXPO_PUBLIC_API_URL to be a valid public HTTPS URL.");
  }

  if (
    url.protocol !== "https:" ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    isLocalOrPrivateHost(url.hostname)
  ) {
    throw new Error("Production builds require EXPO_PUBLIC_API_URL to point to a public HTTPS backend.");
  }
}

function createAppConfig({ config }) {
  const isProductionBuild =
    process.env.EAS_BUILD_PROFILE === "production" ||
    process.env.APP_ENV === "production";

  if (isProductionBuild) {
    validateProductionApiUrl(process.env.EXPO_PUBLIC_API_URL);
  }

  return config;
}

module.exports = createAppConfig;
module.exports.isLocalOrPrivateHost = isLocalOrPrivateHost;
module.exports.validateProductionApiUrl = validateProductionApiUrl;
