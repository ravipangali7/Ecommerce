/// <reference types="vite/client" />

/** Set at build/dev time from vite.config (credentials + optional VITE_CHATWITHLEAD_WIDGET). */
declare const __CHATWITHLEAD_WIDGET__: boolean;

interface ImportMetaEnv {
  /** Full API origin including /api path (e.g. https://api.facialfantasy.com/api). */
  readonly VITE_API_BASE?: string;
  readonly VITE_CHATBOT_WIDGET_PUBLIC_KEY?: string;
  /** Full Tidio script URL from the dashboard when it is not the default code.tidio.co pattern. */
  readonly VITE_CHATBOT_WIDGET_SCRIPT_URL?: string;
  /** When "1", show Contact/WhatsApp support only (no Tidio script). */
  readonly VITE_CHATBOT_FALLBACK_ONLY?: string;
  /** Google Sign-In (GSI) OAuth Web client ID; origin must be allowed in Google Cloud Console. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** Optional: "1" force show, "0" force hide. If unset, widget shows when CHATWITHLEAD_* are set (see vite.config). */
  readonly VITE_CHATWITHLEAD_WIDGET?: string;
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_FIREBASE_VAPID_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
