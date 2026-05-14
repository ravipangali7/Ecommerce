import { getApp, getApps, initializeApp } from "firebase/app";
import { getMessaging, getToken, isSupported, onMessage, type Messaging } from "firebase/messaging";
import { toast } from "sonner";
import { apiPost, bootstrapAuth } from "@/lib/api";
import { getAccessToken, getRefreshToken } from "@/lib/auth";
import {
  FCM_LAST_SENT_TOKEN_KEY,
  getFirebaseVapidKey,
  getFirebaseWebConfig,
  isFirebaseMessagingReady,
} from "@/lib/firebaseWebConfig";

let foregroundMessagingListenerAttached = false;

const log = (...args: unknown[]) => console.log("[FCM]", ...args);

function attachForegroundHandler(messaging: Messaging): void {
  if (foregroundMessagingListenerAttached || typeof window === "undefined") return;
  foregroundMessagingListenerAttached = true;
  onMessage(messaging, (payload) => {
    const title = payload.notification?.title ?? "Notification";
    const description = payload.notification?.body ?? "";
    toast(title, description ? { description } : undefined);
  });
}

/**
 * Obtain an FCM registration token and POST it to `/api/auth/fcm-token/` with body `{ "fcm_token": "..." }`.
 * Mirrors firebase.md checklist: register SW at site root, pass serviceWorkerRegistration to getToken,
 * dedupe with &lt;prefix&gt;_last_sent_fcm_token, subscribe to foreground onMessage.
 */
export async function registerWebPushToken(): Promise<void> {
  try {
    if (typeof window === "undefined" || typeof Notification === "undefined") {
      log("skip: not a browser environment");
      return;
    }

    let access = getAccessToken();
    if (!access && getRefreshToken()) {
      log("no access token; attempting bootstrapAuth()");
      await bootstrapAuth();
      access = getAccessToken();
    }
    if (!access) {
      log("skip: not authenticated (no access token)");
      return;
    }

    if (!(await isSupported())) {
      log("skip: Firebase messaging not supported in this browser");
      return;
    }

    const cfg = getFirebaseWebConfig();
    if (!isFirebaseMessagingReady(cfg)) {
      log("skip: Firebase web config or VAPID key incomplete (check VITE_FIREBASE_* env vars)");
      return;
    }

    if (Notification.permission === "denied") {
      log("skip: notification permission denied");
      return;
    }

    const permission =
      Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (permission !== "granted") {
      log("skip: notification permission not granted", permission);
      return;
    }

    log("registering service worker /firebase-messaging-sw.js");
    const sw = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
    const app = getApps().length ? getApp() : initializeApp(cfg);
    const messaging = getMessaging(app);
    attachForegroundHandler(messaging);

    log("requesting FCM token from Firebase");
    const token = await getToken(messaging, {
      vapidKey: getFirebaseVapidKey(),
      serviceWorkerRegistration: sw,
    });
    const lastSent = localStorage.getItem(FCM_LAST_SENT_TOKEN_KEY);
    if (!token || token === lastSent) {
      log(
        !token ? "skip: Firebase returned no token" : "skip: token unchanged since last successful sync (dedupe)",
      );
      return;
    }

    log("POST /auth/fcm-token/ …");
    await apiPost("/auth/fcm-token/", {
      fcm_token: token,
    });
    localStorage.setItem(FCM_LAST_SENT_TOKEN_KEY, token);
    log("token saved on server; local dedupe key updated");
  } catch (err) {
    console.warn("[FCM] registration failed", err);
  }
}
