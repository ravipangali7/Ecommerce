import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api";

export type FeatureSettingRow = {
  id: number;
  modelName: string;
  label: string;
  isActive: boolean;
  inNavbar: boolean;
};

export type FeatureMap = Map<string, FeatureSettingRow>;

export function buildFeatureMap(rows: FeatureSettingRow[] | undefined): FeatureMap {
  const map: FeatureMap = new Map();
  if (!rows) return map;
  for (const row of rows) {
    map.set(row.modelName.trim().toLowerCase(), row);
  }
  return map;
}

/** Custom label from FeatureSetting takes priority over the built-in default. */
export function featureLabel(map: FeatureMap | undefined, modelName: string, defaultLabel: string): string {
  const custom = map?.get(modelName.trim().toLowerCase())?.label?.trim();
  return custom || defaultLabel;
}

/** Missing rows stay enabled so existing installs keep working until seeded. */
export function featureIsActive(map: FeatureMap | undefined, modelName: string): boolean {
  const row = map?.get(modelName.trim().toLowerCase());
  if (!row) return true;
  return row.isActive;
}

export function featureInNavbar(map: FeatureMap | undefined, modelName: string): boolean {
  const row = map?.get(modelName.trim().toLowerCase());
  if (!row) return false;
  return row.inNavbar;
}

/** Storefront header/mobile nav: missing rows stay visible until FeatureSetting is seeded. */
export function storefrontNavVisible(map: FeatureMap | undefined, modelName: string): boolean {
  const row = map?.get(modelName.trim().toLowerCase());
  if (!row) return true;
  return row.isActive && row.inNavbar;
}

export type StorefrontNavLinkDef = {
  to: string;
  featureKey: string;
  defaultLabel: string;
  hot?: boolean;
};

/** Order of storefront header links; each key must exist in Feature settings when using in_navbar. */
export const STOREFRONT_NAV_LINK_DEFS: StorefrontNavLinkDef[] = [
  { to: "/flash-deals", featureKey: "flashdeal", defaultLabel: "Flash Deals", hot: true },
  { to: "/brands", featureKey: "brand", defaultLabel: "Brands" },
  { to: "/booking", featureKey: "booking", defaultLabel: "Book appointment" },
  { to: "/account/redeem", featureKey: "redeem", defaultLabel: "Redeem" },
  { to: "/blog", featureKey: "blogpost", defaultLabel: "Blog" },
  { to: "/emi-calculator", featureKey: "emicalculator", defaultLabel: "EMI Calculator" },
  { to: "/locations", featureKey: "location", defaultLabel: "Locations" },
  { to: "/contact", featureKey: "contact", defaultLabel: "Contact" },
];

export function buildStorefrontNavLinks(
  map: FeatureMap | undefined,
): Array<StorefrontNavLinkDef & { label: string }> {
  return STOREFRONT_NAV_LINK_DEFS.filter(link => storefrontNavVisible(map, link.featureKey)).map(link => ({
    ...link,
    label: featureLabel(map, link.featureKey, link.defaultLabel),
  }));
}

export function useFeatureSettings() {
  const query = useQuery({
    queryKey: ["feature-settings"],
    queryFn: () => apiGet<FeatureSettingRow[]>("/feature-settings/"),
    staleTime: 120_000,
    retry: false,
  });
  const map = useMemo(() => buildFeatureMap(query.data), [query.data]);
  const storefrontNavLinks = useMemo(() => buildStorefrontNavLinks(map), [map]);
  return { ...query, map, storefrontNavLinks };
}
