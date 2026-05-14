import { ProductCardProduct } from "@/components/shared/ProductCard";

const RECENTLY_VIEWED_KEY = "recently_viewed_products";
const MAX_RECENTLY_VIEWED = 20;

export type RecentlyViewedProduct = ProductCardProduct & {
  viewedAt: string;
};

export const getRecentlyViewedProducts = (): RecentlyViewedProduct[] => {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENTLY_VIEWED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentlyViewedProduct[]) : [];
  } catch {
    return [];
  }
};

export const addRecentlyViewedProduct = (product: ProductCardProduct): RecentlyViewedProduct[] => {
  if (typeof window === "undefined") return [];
  const current = getRecentlyViewedProducts().filter(p => p.id !== product.id);
  const next: RecentlyViewedProduct[] = [{ ...product, viewedAt: new Date().toISOString() }, ...current].slice(
    0,
    MAX_RECENTLY_VIEWED,
  );
  window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
  return next;
};
