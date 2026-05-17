import { useEffect, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";
import type { ColorKey } from "@/constants/color_constants";
import { setThemeOverrides } from "@/lib/theme";
import type { StorefrontPublicSettings } from "@/lib/storefrontSettings";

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

  useEffect(() => {
    setThemeOverrides(data?.colorJson as Partial<Record<ColorKey, string>> | undefined);
  }, [data?.colorJson]);

  return <>{children}</>;
}
