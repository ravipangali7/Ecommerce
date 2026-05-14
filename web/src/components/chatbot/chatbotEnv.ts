/** Default Tidio public key (overridable via `VITE_CHATBOT_WIDGET_PUBLIC_KEY`). */
export const DEFAULT_TIDIO_PUBLIC_KEY = "7a1a0726-4723-4774-af6c-36c021851aec";

/** Vite/dotenv may leave matching quotes in the value — strip so the Tidio URL is valid. */
export function normalizeViteEnvString(value: string | undefined): string {
  if (value === undefined || value === null) return "";
  let s = String(value).trim();
  if (s.length >= 2 && ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

export function viteEnvFlag(value: string | undefined): boolean {
  const v = normalizeViteEnvString(value).toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

/** Always returns a Tidio script URL (built-in default key unless env overrides). */
export function resolveTidioScriptSrc(): string {
  const full = normalizeViteEnvString(import.meta.env.VITE_CHATBOT_WIDGET_SCRIPT_URL as string | undefined);
  if (full) return full;
  const key =
    normalizeViteEnvString(import.meta.env.VITE_CHATBOT_WIDGET_PUBLIC_KEY as string | undefined) ||
    DEFAULT_TIDIO_PUBLIC_KEY;
  return `https://code.tidio.co/${key}.js`;
}
