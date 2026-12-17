const assert = require("node:assert/strict");
const { existsSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const createAppConfig = require("./app.config.js");
const appConfig = require("./app.json").expo;
const easConfig = require("./eas.json");
const {
  isLocalOrPrivateHost,
  validateProductionApiUrl,
} = createAppConfig;

test("release API validation accepts a public HTTPS backend URL", () => {
  assert.doesNotThrow(() => validateProductionApiUrl("https://api.nemoai.example"));
});

test("release API validation rejects missing, insecure, and credential-bearing URLs", () => {
  for (const value of [
    "",
    "http://api.nemoai.example",
    "https://user:password@api.nemoai.example",
    "https://api.nemoai.example?token=private",
    "https://api.nemoai.example#fragment",
  ]) {
    assert.throws(() => validateProductionApiUrl(value));
  }
});

test("release API validation rejects local and private-network hosts", () => {
  for (const hostname of [
    "localhost",
    "preview.localhost",
    "127.0.0.1",
    "10.0.2.2",
    "192.168.1.5",
    "[::1]",
  ]) {
    assert.equal(isLocalOrPrivateHost(hostname), true, hostname);
    assert.throws(() => validateProductionApiUrl(`https://${hostname}`), hostname);
  }
});

test("production Expo config requires an explicit public backend URL", () => {
  const previousEnvironment = process.env.APP_ENV;
  const previousApiUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.APP_ENV = "production";
  delete process.env.EXPO_PUBLIC_API_URL;
  try {
    assert.throws(() => createAppConfig({ config: {} }), /public HTTPS backend/);
  } finally {
    if (previousEnvironment === undefined) delete process.env.APP_ENV;
    else process.env.APP_ENV = previousEnvironment;
    if (previousApiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = previousApiUrl;
  }
});

test("Android release profiles target APK preview and AAB production builds", () => {
  assert.equal(appConfig.android.package, "com.humanityfounders.nemoai");
  assert.equal(easConfig.build.preview.android.buildType, "apk");
  assert.equal(easConfig.build.production.android.buildType, "app-bundle");
  assert.equal(easConfig.build.preview.environment, "preview");
  assert.equal(easConfig.build.production.environment, "production");
});

test("configured app icon, splash, adaptive, notification, and web assets exist", () => {
  const assetPaths = [
    appConfig.icon,
    appConfig.android.adaptiveIcon.foregroundImage,
    appConfig.web.favicon,
    appConfig.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-splash-screen")[1].image,
    appConfig.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-notifications")[1].icon,
  ];
  for (const assetPath of assetPaths) {
    assert.equal(existsSync(path.resolve(__dirname, assetPath)), true, assetPath);
  }
});
