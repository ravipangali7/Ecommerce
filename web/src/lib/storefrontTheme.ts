import {
  STOREFRONT_THEME_IDS,
  THEME_CONSTANTS,
  type ColorKey,
  type StorefrontThemeId,
  type ThemePalette,
} from "@/constants/theme_constants";

const DEFAULT_THEME: StorefrontThemeId = "general";

let activeTheme: StorefrontThemeId = resolveEnvTheme();
let apiTheme: StorefrontThemeId | null = null;

function isValidTheme(value: string | undefined | null): value is StorefrontThemeId {
  return value != null && STOREFRONT_THEME_IDS.includes(value as StorefrontThemeId);
}

function resolveEnvTheme(): StorefrontThemeId {
  const env = String(import.meta.env.VITE_STOREFRONT_THEME ?? "").trim().toLowerCase();
  return isValidTheme(env) ? env : DEFAULT_THEME;
}

/** Env default; optional API value from /settings/public/ wins when set. */
export function resolveStorefrontTheme(apiValue?: string | null): StorefrontThemeId {
  if (isValidTheme(apiValue?.trim().toLowerCase())) {
    return apiValue.trim().toLowerCase() as StorefrontThemeId;
  }
  if (apiTheme) return apiTheme;
  return resolveEnvTheme();
}

export function getActiveStorefrontTheme(): StorefrontThemeId {
  return activeTheme;
}

export function setActiveStorefrontTheme(theme: StorefrontThemeId, fromApi = false): void {
  activeTheme = theme;
  if (fromApi) apiTheme = theme;
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = theme;
  }
}

export function getThemePalette(id: StorefrontThemeId = activeTheme): ThemePalette {
  return THEME_CONSTANTS[id];
}

export function getBaseColor(key: ColorKey, id: StorefrontThemeId = activeTheme): string {
  return THEME_CONSTANTS[id][key];
}

export function isCosmeticTheme(id: StorefrontThemeId = activeTheme): boolean {
  return id === "cosmetic";
}

export function isGeneralTheme(id: StorefrontThemeId = activeTheme): boolean {
  return id === "general";
}

// Initialize data-theme on load
setActiveStorefrontTheme(activeTheme);
