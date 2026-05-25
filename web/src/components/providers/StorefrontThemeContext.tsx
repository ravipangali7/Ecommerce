import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { STOREFRONT_THEME_META, type StorefrontThemeId } from "@/constants/theme_constants";
import { getActiveStorefrontTheme } from "@/lib/storefrontTheme";

type StorefrontThemeContextValue = {
  theme: StorefrontThemeId;
  meta: (typeof STOREFRONT_THEME_META)[StorefrontThemeId];
  isCosmetic: boolean;
};

const StorefrontThemeContext = createContext<StorefrontThemeContextValue>({
  theme: "general",
  meta: STOREFRONT_THEME_META.general,
  isCosmetic: false,
});

export function StorefrontThemeContextProvider({
  theme,
  children,
}: {
  theme: StorefrontThemeId;
  children: ReactNode;
}) {
  const [current, setCurrent] = useState(theme);

  useEffect(() => {
    setCurrent(theme);
  }, [theme]);

  const value: StorefrontThemeContextValue = {
    theme: current,
    meta: STOREFRONT_THEME_META[current],
    isCosmetic: current === "cosmetic",
  };

  return <StorefrontThemeContext.Provider value={value}>{children}</StorefrontThemeContext.Provider>;
}

export function useStorefrontThemeContext(): StorefrontThemeContextValue {
  return useContext(StorefrontThemeContext);
}

/** @deprecated Prefer useStorefrontThemeContext for reactive updates */
export function useStorefrontTheme(): StorefrontThemeId {
  return useStorefrontThemeContext().theme;
}

export function useStorefrontThemeMeta() {
  return useStorefrontThemeContext().meta;
}

export function useIsCosmeticTheme(): boolean {
  return useStorefrontThemeContext().isCosmetic;
}
