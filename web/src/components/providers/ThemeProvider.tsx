import { useEffect, useMemo, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { ColorKey } from "@/constants/theme_constants";
import { resolveStorefrontTheme } from "@/lib/storefrontTheme";
import { setStorefrontThemeAndColors } from "@/lib/theme";
import type { StorefrontPublicSettings } from "@/lib/storefrontSettings";
import { StorefrontThemeContextProvider } from "@/components/providers/StorefrontThemeContext";

type ThemeProviderProps = {
  children: ReactNode;
};

export function ThemeProvider({ children }: ThemeProviderProps) {
  const { data } = useQuery({
    queryKey: ["settings", "public"],
    queryFn: () => apiGet<StorefrontPublicSettings>("/settings/public/"),
    staleTime: 60_000,
    retry: 1,
  });

  const themeId = useMemo(
    () => resolveStorefrontTheme(data?.storefrontTheme),
    [data?.storefrontTheme],
  );

  useEffect(() => {
    setStorefrontThemeAndColors(
      themeId,
      data?.colorJson as Partial<Record<ColorKey, string>> | undefined,
      Boolean(data?.storefrontTheme),
    );
  }, [themeId, data?.colorJson, data?.storefrontTheme]);

  return (
    <StorefrontThemeContextProvider theme={themeId}>{children}</StorefrontThemeContextProvider>
  );
}
