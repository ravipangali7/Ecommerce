import type { ColorKey } from "@/constants/theme_constants";

export type ColorFieldInputType = "color" | "text";

export type ColorFieldSpec = {
  key: ColorKey;
  label: string;
  hint?: string;
  inputType: ColorFieldInputType;
};

export type ColorFieldGroup = {
  title: string;
  description?: string;
  fields: ColorFieldSpec[];
};

export const COLOR_FIELD_GROUPS: ColorFieldGroup[] = [
  {
    title: "Brand",
    fields: [
      { key: "primary", label: "Primary", inputType: "color" },
      { key: "primaryHover", label: "Primary hover", inputType: "color" },
      { key: "primaryLight", label: "Primary light", inputType: "color" },
      { key: "primaryDark", label: "Primary dark", inputType: "color" },
      { key: "secondary", label: "Secondary", inputType: "color" },
      { key: "secondaryLight", label: "Secondary light", inputType: "color" },
      { key: "accent", label: "Accent", inputType: "color" },
      { key: "accentLight", label: "Accent light", inputType: "color" },
    ],
  },
  {
    title: "Neutrals",
    fields: [
      { key: "white", label: "White", inputType: "color" },
      { key: "black", label: "Black", inputType: "color" },
      { key: "gray50", label: "Gray 50", inputType: "color" },
      { key: "gray100", label: "Gray 100", inputType: "color" },
      { key: "gray200", label: "Gray 200", inputType: "color" },
      { key: "gray300", label: "Gray 300", inputType: "color" },
      { key: "gray400", label: "Gray 400", inputType: "color" },
      { key: "gray500", label: "Gray 500", inputType: "color" },
      { key: "gray600", label: "Gray 600", inputType: "color" },
      { key: "gray700", label: "Gray 700", inputType: "color" },
      { key: "gray800", label: "Gray 800", inputType: "color" },
      { key: "gray900", label: "Gray 900", inputType: "color" },
    ],
  },
  {
    title: "Semantic",
    fields: [
      { key: "success", label: "Success", inputType: "color" },
      { key: "successLight", label: "Success light", inputType: "color" },
      { key: "warning", label: "Warning", inputType: "color" },
      { key: "warningLight", label: "Warning light", inputType: "color" },
      { key: "error", label: "Error", inputType: "color" },
      { key: "errorLight", label: "Error light", inputType: "color" },
      { key: "info", label: "Info", inputType: "color" },
      { key: "infoLight", label: "Info light", inputType: "color" },
      {
        key: "freeGiftBannerGradient",
        label: "Free gift banner gradient",
        inputType: "text",
        hint: "CSS gradient, e.g. linear-gradient(90deg, #4ADE80, #15803d)",
      },
    ],
  },
  {
    title: "Surfaces",
    fields: [
      { key: "bgPage", label: "Page background", inputType: "color" },
      { key: "bgCard", label: "Card background", inputType: "color" },
      { key: "bgAdminPage", label: "Admin page background", inputType: "color" },
      { key: "bgAdminSidebar", label: "Admin sidebar", inputType: "color" },
      { key: "bgAdminHeader", label: "Admin header", inputType: "color" },
    ],
  },
  {
    title: "Typography",
    fields: [
      { key: "textPrimary", label: "Primary text", inputType: "color" },
      { key: "textSecondary", label: "Secondary text", inputType: "color" },
      { key: "textMuted", label: "Muted text", inputType: "color" },
      { key: "textInverse", label: "Inverse text", inputType: "color" },
      { key: "textLink", label: "Link text", inputType: "color" },
    ],
  },
  {
    title: "Borders & overlays",
    fields: [
      { key: "border", label: "Border", inputType: "color" },
      { key: "borderFocus", label: "Focus border", inputType: "color" },
      {
        key: "overlay",
        label: "Overlay",
        inputType: "text",
        hint: "Supports rgba(), e.g. rgba(0,0,0,0.5)",
      },
      {
        key: "overlayLight",
        label: "Light overlay",
        inputType: "text",
        hint: "Supports rgba(), e.g. rgba(0,0,0,0.1)",
      },
    ],
  },
  {
    title: "Mobile navigation",
    fields: [
      { key: "mobileBottomBar", label: "Bottom bar", inputType: "color" },
      { key: "mobileNavActive", label: "Active icon", inputType: "color" },
      { key: "mobileNavInactive", label: "Inactive icon", inputType: "color" },
    ],
  },
];

export const ALL_COLOR_FIELD_SPECS = COLOR_FIELD_GROUPS.flatMap((g) => g.fields);
