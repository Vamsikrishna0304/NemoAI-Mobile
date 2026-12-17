import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { registerPushToken, unregisterPushToken } from "./notifications.ts";
import { pushRegistrationBlockReason } from "./notificationPresentation.ts";

const storedTokenKey = "nemo-expo-push-registration";

type StoredPushRegistration = {
  userId: string;
  token: string;
};

async function loadStoredRegistration(): Promise<StoredPushRegistration | null> {
  const raw = await SecureStore.getItemAsync(storedTokenKey);
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      value &&
      typeof value === "object" &&
      "userId" in value &&
      typeof value.userId === "string" &&
      "token" in value &&
      typeof value.token === "string"
    ) return { userId: value.userId, token: value.token };
    return null;
  } catch {
    return null;
  }
}

function configuredProjectId() {
  const environmentProjectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim();
  if (environmentProjectId) return environmentProjectId;

  const extra = Constants.expoConfig?.extra;
  if (extra && typeof extra === "object" && "eas" in extra) {
    const eas = extra.eas;
    if (eas && typeof eas === "object" && "projectId" in eas && typeof eas.projectId === "string") {
      return eas.projectId;
    }
  }
  return null;
}

export class PushRegistrationError extends Error {
  readonly reason: "unsupported" | "permission_denied" | "project_id_missing" | "registration_failed";

  constructor(
    reason: PushRegistrationError["reason"],
    message: string,
  ) {
    super(message);
    this.name = "PushRegistrationError";
    this.reason = reason;
  }
}

export async function registerCurrentDeviceForPush(accessToken: string, userId: string) {
  if (Platform.OS === "web") {
    throw new PushRegistrationError("unsupported", "Remote push notifications are not supported in the web app. In-app notifications remain available.");
  }
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Nemo financial notifications",
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#9BE7D8",
    });
  }

  let permission = await Notifications.getPermissionsAsync();
  if (permission.status !== "granted") {
    permission = await Notifications.requestPermissionsAsync();
  }
  const blockReason = pushRegistrationBlockReason(
    Platform.OS,
    permission.status === "granted",
    configuredProjectId(),
  );
  if (blockReason === "unsupported") {
    throw new PushRegistrationError(blockReason, "Remote push notifications are not supported in the web app. In-app notifications remain available.");
  }
  if (blockReason === "permission_denied") {
    throw new PushRegistrationError(blockReason, "Notifications are disabled for Nemo in your device settings. You can still use the in-app notification centre.");
  }
  if (blockReason === "project_id_missing") {
    throw new PushRegistrationError(blockReason, "Set EXPO_PUBLIC_EAS_PROJECT_ID or configure extra.eas.projectId before registering push notifications.");
  }

  try {
    const projectId = configuredProjectId();
    if (!projectId) {
      throw new PushRegistrationError("project_id_missing", "Configure an EAS project ID before registering push notifications.");
    }
    const expoPushToken = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await registerPushToken(accessToken, expoPushToken);
    await SecureStore.setItemAsync(storedTokenKey, JSON.stringify({ userId, token: expoPushToken }));
    return expoPushToken;
  } catch (error) {
    if (error instanceof PushRegistrationError) throw error;
    throw new PushRegistrationError("registration_failed", "This device could not be registered. Check your connection and Expo push configuration, then retry.");
  }
}

export async function removeCurrentDevicePushRegistration(accessToken: string, userId: string) {
  if (Platform.OS === "web") return;
  const registration = await loadStoredRegistration();
  if (!registration || registration.userId !== userId) return;
  await unregisterPushToken(accessToken, registration.token);
  await SecureStore.deleteItemAsync(storedTokenKey);
}

export async function hasCurrentDevicePushRegistration(userId: string) {
  if (Platform.OS === "web") return false;
  const registration = await loadStoredRegistration();
  return registration?.userId === userId;
}
