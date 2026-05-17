import type { FirebaseOptions } from "firebase/app";

/**
 * Stable localStorage prefix for storefront auth (firebase.md recommends a short stable product prefix).
 * Used only for FCM dedupe and related keys.
 */
export const STOREFRONT_PREFIX = "Ecommerce";

/** Dedupe FCM registration POSTs (firebase.md: &lt;prefix&gt;_last_sent_fcm_token). */
export const FCM_LAST_SENT_TOKEN_KEY = `${STOREFRONT_PREFIX}_last_sent_fcm_token`;

/**
 * Env-driven Firebase web config (see firebase.md §1.2, §Part 3.1 — VITE_FIREBASE_* in .env).
 */
export function getFirebaseWebConfig(): FirebaseOptions {
  return {
    apiKey: String(import.meta.env.VITE_FIREBASE_API_KEY ?? "").trim(),
    authDomain: String(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "").trim(),
    projectId: String(import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "").trim(),
    storageBucket: String(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? "").trim(),
    messagingSenderId: String(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "").trim(),
    appId: String(import.meta.env.VITE_FIREBASE_APP_ID ?? "").trim(),
  };
}

export function isFirebaseMessagingReady(cfg: FirebaseOptions): boolean {
  const vapid = getFirebaseVapidKey();
  return Boolean(
    cfg.apiKey && cfg.projectId && cfg.messagingSenderId && cfg.appId && vapid,
  );
}

/** Firebase Console → Cloud Messaging → Web Push certificates (firebase.md §3.1). */
export function getFirebaseVapidKey(): string {
  return String((import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined) ?? "").trim();
}
