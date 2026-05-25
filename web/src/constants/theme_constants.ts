/** Storefront theme palettes — keep general in sync with `index.css` `:root`. */

export type StorefrontThemeId = "general" | "cosmetic";

export type ThemePalette = {
  primary: string;
  primaryHover: string;
  primaryLight: string;
  primaryDark: string;
  secondary: string;
  secondaryLight: string;
  accent: string;
  accentLight: string;
  white: string;
  gray50: string;
  gray100: string;
  gray200: string;
  gray300: string;
  gray400: string;
  gray500: string;
  gray600: string;
  gray700: string;
  gray800: string;
  gray900: string;
  black: string;
  success: string;
  successLight: string;
  freeGiftBannerGradient: string;
  warning: string;
  warningLight: string;
  error: string;
  errorLight: string;
  info: string;
  infoLight: string;
  bgPage: string;
  bgCard: string;
  bgAdminPage: string;
  bgAdminSidebar: string;
  bgAdminHeader: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  textLink: string;
  border: string;
  borderFocus: string;
  overlay: string;
  overlayLight: string;
  mobileBottomBar: string;
  mobileNavActive: string;
  mobileNavInactive: string;
};

const GENERAL_PALETTE: ThemePalette = {
  primary: "#2563EB",
  primaryHover: "#1D4ED8",
  primaryLight: "#EFF6FF",
  primaryDark: "#1E40AF",
  secondary: "#1E3A8A",
  secondaryLight: "#1D4ED8",
  accent: "#3B82F6",
  accentLight: "#DBEAFE",
  white: "#FFFFFF",
  gray50: "#F8FAFC",
  gray100: "#F1F5F9",
  gray200: "#E2E8F0",
  gray300: "#CBD5E1",
  gray400: "#94A3B8",
  gray500: "#64748B",
  gray600: "#475569",
  gray700: "#334155",
  gray800: "#1E293B",
  gray900: "#0F172A",
  black: "#020617",
  success: "#16A34A",
  successLight: "#DCFCE7",
  freeGiftBannerGradient: "linear-gradient(90deg, #93C5FD, #2563EB)",
  warning: "#D97706",
  warningLight: "#FEF3C7",
  error: "#DC2626",
  errorLight: "#FEE2E2",
  info: "#2563EB",
  infoLight: "#EFF6FF",
  bgPage: "#F8FAFC",
  bgCard: "#FFFFFF",
  bgAdminPage: "#F1F5F9",
  bgAdminSidebar: "#1E3A8A",
  bgAdminHeader: "#FFFFFF",
  textPrimary: "#0F172A",
  textSecondary: "#334155",
  textMuted: "#64748B",
  textInverse: "#FFFFFF",
  textLink: "#2563EB",
  border: "#E2E8F0",
  borderFocus: "#2563EB",
  overlay: "rgba(15, 23, 42, 0.45)",
  overlayLight: "rgba(37, 99, 235, 0.12)",
  mobileBottomBar: "#FFFFFF",
  mobileNavActive: "#2563EB",
  mobileNavInactive: "#94A3B8",
};

const COSMETIC_PALETTE: ThemePalette = {
  primary: "#EC4899",
  primaryHover: "#DB2777",
  primaryLight: "#FDF2F8",
  primaryDark: "#9D174D",
  secondary: "#831843",
  secondaryLight: "#9D174D",
  accent: "#F472B6",
  accentLight: "#FCE7F3",
  white: "#FFFFFF",
  gray50: "#FFF5F7",
  gray100: "#FDF2F8",
  gray200: "#FCE7F3",
  gray300: "#FBCFE8",
  gray400: "#F9A8D4",
  gray500: "#D16B8A",
  gray600: "#BE185D",
  gray700: "#9D174D",
  gray800: "#831843",
  gray900: "#500724",
  black: "#3B051F",
  success: "#16A34A",
  successLight: "#DCFCE7",
  freeGiftBannerGradient: "linear-gradient(90deg, #F9A8D4, #DB2777)",
  warning: "#D97706",
  warningLight: "#FEF3C7",
  error: "#DC2626",
  errorLight: "#FEE2E2",
  info: "#EC4899",
  infoLight: "#FDF2F8",
  bgPage: "#FFF5F7",
  bgCard: "#FFFFFF",
  bgAdminPage: "#FDF2F8",
  bgAdminSidebar: "#831843",
  bgAdminHeader: "#FFFBFC",
  textPrimary: "#1F2937",
  textSecondary: "#9D174D",
  textMuted: "#6B7280",
  textInverse: "#FFFFFF",
  textLink: "#DB2777",
  border: "#FBCFE8",
  borderFocus: "#EC4899",
  overlay: "rgba(59, 5, 31, 0.45)",
  overlayLight: "rgba(236, 72, 153, 0.12)",
  mobileBottomBar: "#FFFBFC",
  mobileNavActive: "#EC4899",
  mobileNavInactive: "#F9A8D4",
};

export const THEME_CONSTANTS: Record<StorefrontThemeId, ThemePalette> = {
  general: GENERAL_PALETTE,
  cosmetic: COSMETIC_PALETTE,
};

export const STOREFRONT_THEME_META = {
  general: {
    homeVariant: "general" as const,
    borderRadius: "0.75rem",
    sectionTitleColor: "primary",
  },
  cosmetic: {
    homeVariant: "cosmetic" as const,
    borderRadius: "0.5rem",
    sectionTitleColor: "primary" as const,
    pastelPeach: "#FFF4E0",
    pastelMint: "#E0F2F1",
    pastelLavender: "#F3E5F5",
    pastelBlush: "#FFF0F5",
    pastelDeliveryBanner: "#E3F2FD",
    categoryPastels: ["#FFF4E0", "#E0F2F1", "#F3E5F5", "#FFF0F5", "#FCE7F3", "#E3F2FD"] as const,
  },
} as const;

export const STOREFRONT_THEME_IDS: StorefrontThemeId[] = ["general", "cosmetic"];

export type ColorKey = keyof ThemePalette;

export const COLOR_KEYS = Object.keys(GENERAL_PALETTE) as ColorKey[];
