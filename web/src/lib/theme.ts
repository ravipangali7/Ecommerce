import { COLOR_KEYS, type ColorKey } from "@/constants/theme_constants";
import { getActiveStorefrontTheme, getBaseColor, setActiveStorefrontTheme, type StorefrontThemeId } from "@/lib/storefrontTheme";

const COLOR_CSS_VAR: Record<ColorKey, string> = {
  primary: "--color-primary",
  primaryHover: "--color-primary-hover",
  primaryLight: "--color-primary-light",
  primaryDark: "--color-primary-dark",
  secondary: "--color-secondary",
  secondaryLight: "--color-secondary-light",
  accent: "--color-accent",
  accentLight: "--color-accent-light",
  white: "--color-white",
  gray50: "--color-gray-50",
  gray100: "--color-gray-100",
  gray200: "--color-gray-200",
  gray300: "--color-gray-300",
  gray400: "--color-gray-400",
  gray500: "--color-gray-500",
  gray600: "--color-gray-600",
  gray700: "--color-gray-700",
  gray800: "--color-gray-800",
  gray900: "--color-gray-900",
  black: "--color-black",
  success: "--color-success",
  successLight: "--color-success-light",
  freeGiftBannerGradient: "--color-free-gift-banner-gradient",
  warning: "--color-warning",
  warningLight: "--color-warning-light",
  error: "--color-error",
  errorLight: "--color-error-light",
  info: "--color-info",
  infoLight: "--color-info-light",
  bgPage: "--color-bg-page",
  bgCard: "--color-bg-card",
  bgAdminPage: "--color-bg-admin-page",
  bgAdminSidebar: "--color-bg-admin-sidebar",
  bgAdminHeader: "--color-bg-admin-header",
  textPrimary: "--color-text-primary",
  textSecondary: "--color-text-secondary",
  textMuted: "--color-text-muted",
  textInverse: "--color-text-inverse",
  textLink: "--color-text-link",
  border: "--color-border",
  borderFocus: "--color-border-focus",
  overlay: "--color-overlay",
  overlayLight: "--color-overlay-light",
  mobileBottomBar: "--color-mobile-bottom-bar",
  mobileNavActive: "--color-mobile-nav-active",
  mobileNavInactive: "--color-mobile-nav-inactive",
};

let runtimeOverrides: Partial<Record<ColorKey, string>> = {};

export function getResolvedColor(key: ColorKey): string {
  const override = runtimeOverrides[key]?.trim();
  if (override) return override;
  return getBaseColor(key);
}

export function getResolvedTheme(): Record<ColorKey, string> {
  const out = {} as Record<ColorKey, string>;
  for (const key of COLOR_KEYS) {
    out[key] = getResolvedColor(key);
  }
  return out;
}

export function applyThemeToDocument(overrides?: Partial<Record<ColorKey, string>>): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const themeId = getActiveStorefrontTheme();
  for (const key of COLOR_KEYS) {
    const value = overrides?.[key]?.trim() || getBaseColor(key, themeId);
    root.style.setProperty(COLOR_CSS_VAR[key], value);
  }
}

export function setStorefrontThemeAndColors(
  themeId: StorefrontThemeId,
  overrides?: Partial<Record<ColorKey, string>>,
  fromApi = false,
): void {
  setActiveStorefrontTheme(themeId, fromApi);
  setThemeOverrides(overrides);
}

export function setThemeOverrides(overrides?: Partial<Record<ColorKey, string>>): void {
  runtimeOverrides = {};
  if (overrides) {
    for (const key of COLOR_KEYS) {
      const value = overrides[key]?.trim();
      if (value) runtimeOverrides[key] = value;
    }
  }
  applyThemeToDocument(runtimeOverrides);
}

applyThemeToDocument();
