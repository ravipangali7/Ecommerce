import { normalizeViteEnvString } from "@/components/chatbot/chatbotEnv";

/** OAuth Web client ID — must list this site under Authorized JavaScript origins in Google Cloud Console. */
export const GOOGLE_CLIENT_ID =
  normalizeViteEnvString(import.meta.env.VITE_GOOGLE_CLIENT_ID) ||
  "386184793784-sue5qvr6l3mgq8dcsk6mk74oc04em2v0.apps.googleusercontent.com";
